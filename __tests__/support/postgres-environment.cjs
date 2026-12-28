const { TestEnvironment } = require('jest-environment-node');
const { PGlite } = require('@electric-sql/pglite');

module.exports = class PostgresEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    // Load the PostgreSQL WASM runtime outside Jest's CommonJS sandbox.
    this.global.openGroupTestDatabase = () => PGlite.create();
  }
};
