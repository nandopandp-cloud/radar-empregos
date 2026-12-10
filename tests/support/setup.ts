// Tests never call external services: AI work is scheduled with `after()`,
// which is mocked and never executed. The key only enables the code paths.
process.env.ANTHROPIC_API_KEY = "test-key-not-used";
process.env.BLOB_READ_WRITE_TOKEN = "";
process.env.DATABASE_URL = "pglite://memory";
process.env.AI_MONTHLY_BUDGET_USD = "10";
