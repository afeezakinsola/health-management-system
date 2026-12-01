
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const auditAction = require("../middleware/auditAction");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    instance: {
      launchTimeout: 30000,
    },
  });

  await mongoose.connect(mongoServer.getUri());
}, 60000);

afterAll(async () => {
  // Allow outstanding audit writes to finish before closing MongoDB.
  await auditAction.waitForAuditWrites();

  await mongoose.disconnect();

  if (mongoServer) {
    await mongoServer.stop();
  }
}, 30000);
