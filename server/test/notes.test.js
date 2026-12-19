import { expect } from "chai";
import request from "supertest";
import { app } from "../src/app.js";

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
});