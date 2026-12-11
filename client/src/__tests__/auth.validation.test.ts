import { loginSchema, signupSchema } from "../validations/auth.validation";

describe("Auth Zod Validation Schemas", () => {
  describe("loginSchema", () => {
    it("should accept valid email and password", () => {
      const validData = {
        email: "user@example.com",
        password: "password123",
      };
      const result = loginSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("should reject invalid email format", () => {
      const invalidData = {
        email: "not-an-email",
        password: "password123",
      };
      const result = loginSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe("Please enter a valid email address");
      }
    });

    it("should reject password shorter than 6 characters", () => {
      const invalidData = {
        email: "user@example.com",
        password: "123",
      };
      const result = loginSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe("Password must be at least 6 characters long");
      }
    });
  });

  describe("signupSchema", () => {
    it("should accept valid signup data", () => {
      const validData = {
        name: "Ammar Zahid",
        email: "ammar@example.com",
        password: "password123",
      };
      const result = signupSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("should reject name with less than 2 characters", () => {
      const invalidData = {
        name: "A",
        email: "ammar@example.com",
        password: "password123",
      };
      const result = signupSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toBe("Name must be at least 2 characters long");
      }
    });
  });
});
