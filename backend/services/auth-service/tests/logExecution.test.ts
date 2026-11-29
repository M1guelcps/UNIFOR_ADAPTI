import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LogExecution } from "../src/aspects/logExecution.js";

describe("LogExecution - Aspecto AOP", () => {
  it("registra início e conclusão e preserva o retorno", async () => {
    const logs: string[] = [];
    const originalInfo = console.info;

    console.info = (...args: unknown[]) => {
      logs.push(args.join(" "));
    };

    try {
      class TestService {
        @LogExecution()
        static async execute() {
          return "resultado";
        }
      }

      const result = await TestService.execute();

      assert.equal(result, "resultado");
      assert.ok(logs.some(log => log.includes("execute iniciado")));
      assert.ok(logs.some(log => log.includes("execute concluído")));
    } finally {
      console.info = originalInfo;
    }
  });

  it("registra falha e propaga o erro original", async () => {
    const logs: string[] = [];
    const originalError = console.error;
    const expectedError = new Error("Falha simulada");

    console.error = (...args: unknown[]) => {
      logs.push(args.join(" "));
    };

    try {
      class TestService {
        @LogExecution()
        static async execute() {
          throw expectedError;
        }
      }

      await assert.rejects(
        TestService.execute(),
        error => error === expectedError
      );

      assert.ok(logs.some(log => log.includes("execute falhou")));
      assert.ok(logs.some(log => log.includes("Error")));
    } finally {
      console.error = originalError;
    }
  });
});
