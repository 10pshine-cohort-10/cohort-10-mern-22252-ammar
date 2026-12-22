import { expect } from "chai";
import express from "express";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import request from "supertest";
import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { createAnalyticsRateLimiter } from "../src/modules/notes/notes.routes.js";

describe("Notes Routes Security & Authentication", () => {
  it("GET /api/v1/notes should reject unauthenticated requests with 401", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app).get("/api/v1/notes");
      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal("Authentication token is required");
    } catch (error) {
      throw error;
    }
  });

  it("POST /api/v1/notes should reject unauthenticated creation requests with 401", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app)
        .post("/api/v1/notes")
        .send({ title: "Secret Note", content: "Top secret content" });

      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
    } catch (error) {
      throw error;
    }
  });

  it("GET /api/v1/notes/:id should reject unauthenticated note fetch with 401", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app).get("/api/v1/notes/656565656565656565656565");
      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
    } catch (error) {
      throw error;
    }
  });

  it("PUT /api/v1/notes/:id should reject unauthenticated note update with 401", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app)
        .put("/api/v1/notes/656565656565656565656565")
        .send({ title: "Updated Title" });

      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
    } catch (error) {
      throw error;
    }
  });

  it("DELETE /api/v1/notes/:id should reject unauthenticated note deletion with 401", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app).delete("/api/v1/notes/656565656565656565656565");
      expect(res.status).to.equal(401);
      expect(res.body.success).to.be.false;
    } catch (error) {
      throw error;
    }
  });

  it("GET /api/v1/notes/analytics should reject expired tokens with 401", async () => {
    const expiredToken = jwt.sign({ id: "656565656565656565656565" }, env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app)
      .get("/api/v1/notes/analytics")
      .set("Authorization", `Bearer ${expiredToken}`);

    expect(res.status).to.equal(401);
    expect(res.body.success).to.be.false;
    expect(res.body.message).to.equal("Invalid or expired token");
  });

  describe("Analytics Rate Limiter Isolation", () => {
    const buildAnalyticsTestApp = () => {
      const testApp = express();
      let dbLookupCount = 0;

      const authLimiter = rateLimit({
        windowMs: 60_000,
        max: 2,
        standardHeaders: true,
        legacyHeaders: false,
        message: { success: false, statusCode: 429, message: "Auth quota exhausted" },
      });
      const unauthLimiter = rateLimit({
        windowMs: 60_000,
        max: 2,
        standardHeaders: true,
        legacyHeaders: false,
        message: { success: false, statusCode: 429, message: "Unauth quota exhausted" },
      });

      testApp.use("/api/v1/notes/analytics", createAnalyticsRateLimiter(authLimiter, unauthLimiter));
      testApp.get("/api/v1/notes/analytics", (req, res) => {
        dbLookupCount += 1;
        res.status(200).json({ success: true, dbLookupCount });
      });

      return { testApp, getDbLookupCount: () => dbLookupCount };
    };

    it("preserves 401 for expired tokens even when the authenticated analytics quota is exhausted", async () => {
      const { testApp, getDbLookupCount } = buildAnalyticsTestApp();
      const validToken = jwt.sign({ id: "656565656565656565656565" }, env.JWT_SECRET, { expiresIn: "5m" });
      const expiredToken = jwt.sign({ id: "656565656565656565656565" }, env.JWT_SECRET, { expiresIn: -10 });

      expect((await request(testApp).get("/api/v1/notes/analytics").set("Authorization", `Bearer ${validToken}`)).status).to.equal(200);
      expect((await request(testApp).get("/api/v1/notes/analytics").set("Authorization", `Bearer ${validToken}`)).status).to.equal(200);

      const throttled = await request(testApp)
        .get("/api/v1/notes/analytics")
        .set("Authorization", `Bearer ${validToken}`);
      expect(throttled.status).to.equal(429);
      expect(getDbLookupCount()).to.equal(2);

      const expiredRes = await request(testApp)
        .get("/api/v1/notes/analytics")
        .set("Authorization", `Bearer ${expiredToken}`);
      expect(expiredRes.status).to.equal(401);
      expect(expiredRes.body.message).to.equal("Invalid or expired token");
      expect(getDbLookupCount()).to.equal(2);
    });

    it("keeps unauthenticated traffic separate from the authenticated analytics quota while still bounding it", async () => {
      const { testApp, getDbLookupCount } = buildAnalyticsTestApp();
      const validToken = jwt.sign({ id: "656565656565656565656565" }, env.JWT_SECRET, { expiresIn: "5m" });

      expect((await request(testApp).get("/api/v1/notes/analytics")).status).to.equal(401);
      expect((await request(testApp).get("/api/v1/notes/analytics")).status).to.equal(401);
      expect((await request(testApp).get("/api/v1/notes/analytics")).status).to.equal(429);
      expect(getDbLookupCount()).to.equal(0);

      const authedRes = await request(testApp)
        .get("/api/v1/notes/analytics")
        .set("Authorization", `Bearer ${validToken}`);
      expect(authedRes.status).to.equal(200);
      expect(getDbLookupCount()).to.equal(1);
    });
  });
});