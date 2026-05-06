import { describe, it, expect } from "vitest";
import { summarizePortalState, PortalState } from "./portal";

describe("portal utilities", () => {
  describe("summarizePortalState", () => {
    it("should generate correct label for state with items", () => {
      const state: PortalState = { tickets: 5, disputes: 3 };
      const result = summarizePortalState(state);
      
      expect(result.label).toBe("5 tickets, 3 disputes");
      expect(result.hasWork).toBe(true);
    });

    it("should generate correct label for state with zero items", () => {
      const state: PortalState = { tickets: 0, disputes: 0 };
      const result = summarizePortalState(state);
      
      expect(result.label).toBe("0 tickets, 0 disputes");
      expect(result.hasWork).toBe(false);
    });

    it("should return hasWork true when only tickets exist", () => {
      const state: PortalState = { tickets: 10, disputes: 0 };
      const result = summarizePortalState(state);
      
      expect(result.hasWork).toBe(true);
    });

    it("should return hasWork true when only disputes exist", () => {
      const state: PortalState = { tickets: 0, disputes: 7 };
      const result = summarizePortalState(state);
      
      expect(result.hasWork).toBe(true);
    });

    it("should handle large numbers correctly", () => {
      const state: PortalState = { tickets: 9999, disputes: 8888 };
      const result = summarizePortalState(state);
      
      expect(result.label).toBe("9999 tickets, 8888 disputes");
    });
  });
});
