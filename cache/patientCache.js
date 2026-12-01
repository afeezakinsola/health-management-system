
const redisClient = require("../config/redis");

const clearPatientCache = async () => {
  // Skip cache operations when Redis is not connected.
  if (!redisClient.isReady) {
    return;
  }

  try {
    const keys = await redisClient.keys("patients:*");

    if (keys.length > 0) {
      await redisClient.del(keys);
      console.log(`Cleared ${keys.length} patient cache key(s).`);
    }
  } catch (error) {
    console.error("Redis cache clear error:", error.message);
  }
};

module.exports = {
  clearPatientCache,
};
