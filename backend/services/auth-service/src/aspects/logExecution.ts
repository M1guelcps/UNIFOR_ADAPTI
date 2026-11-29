export function LogExecution() {
  return function <This, Args extends any[], Return>(
    originalMethod: (this: This, ...args: Args) => Return,
    context: ClassMethodDecoratorContext<
      This,
      (this: This, ...args: Args) => Return
    >
  ) {
    const methodName = String(context.name);
    const className = "AuthService";

    return function (this: This, ...args: Args): Return {
      const start = Date.now();

      console.info(`[AOP] ${className}.${methodName} iniciado`);

      try {
        const result = originalMethod.apply(this, args);

        return (result as unknown as Promise<unknown>).then(
          (value) => {
            console.info(
              `[AOP] ${className}.${methodName} concluído em ${Date.now() - start}ms`
            );
            return value;
          },
          (error: unknown) => {
            console.error(
              `[AOP] ${className}.${methodName} falhou após ${Date.now() - start}ms (${error instanceof Error ? error.name : "UnknownError"})`
            );
            throw error;
          }
        ) as Return;
      } catch (error: unknown) {
        console.error(
          `[AOP] ${className}.${methodName} falhou após ${Date.now() - start}ms (${error instanceof Error ? error.name : "UnknownError"})`
        );
        throw error;
      }
    };
  };
}
