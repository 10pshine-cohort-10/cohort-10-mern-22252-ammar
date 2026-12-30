import { expect } from "chai";
import request from "supertest";
import { app } from "../src/app.js";

describe("Health & Root Endpoints", () => {
  it("GET / should return 200 with API status message", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app).get("/");
      expect(res.status).to.equal(200);
      expect(res.body).to.be.an("object");
      expect(res.body.success).to.be.true;
      expect(res.body.message).to.equal("Notes App API is active");
    } catch (error) {
      throw error;
    }
  });

  it("GET /api/v1/health should return 200 with health metrics", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app).get("/api/v1/health");
      expect(res.status).to.equal(200);
      expect(res.body).to.be.an("object");
      expect(res.body.success).to.be.true;
      expect(res.body.statusCode).to.equal(200);
      expect(res.body.data).to.have.property("status", "healthy");
      expect(res.body.data).to.have.property("uptime");
      expect(res.body.data).to.have.property("timestamp");
    } catch (error) {
      throw error;
    }
  });

  it("GET /non-existent-route should return 404", /** @returns {Promise<void>} */ async () => {
    try {
      const res = await request(app).get("/api/v1/random-route-xyz");
      expect(res.status).to.equal(404);
    } catch (error) {
      throw error;
    }
  });
});