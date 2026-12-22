import mongoose from "mongoose";

mongoose.set("strictQuery", true);

// On Vercel many short-lived copies of the server may run at once, and each keeps its own connections.
const serverless = Boolean(process.env.VERCEL);

async function openDb(uri) {
  // A few connections stay open, so the first visitor after a quiet hour doesn't wait for new ones.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, minPoolSize: serverless ? 0 : 5, maxPoolSize: serverless ? 5 : 100 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") {
    throw new Error(
      "This MongoDB is a standalone server. Orders and stock use transactions, which need a replica set (every Atlas cluster is one)."
    );
  }
  // Unique indexes guard SKUs, transaction IDs and idempotency keys, so wait for them before taking traffic.
  // A serverless copy starts for a waiting visitor; the indexes already exist from the long-running server, and Mongoose still checks them in the background.
  if (!serverless) await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

/** Connects, and tries again while the network is slow. Other problems, such as a wrong password, won't get better by waiting. */
export async function connectDb(uri, tries = 6) {
  try {
    await openDb(uri);
  } catch (error) {
    await mongoose.disconnect();
    if (tries <= 1 || !/ServerSelection|MongoNetwork/.test(error.name)) throw error;
    console.log("The database hasn't answered yet, trying again");
    await connectDb(uri, tries - 1);
  }
}
/** Runs fn in a transaction. MongoDB may call it more than once, so fn must not have outside side effects. */
export async function withTransaction(fn) {
  let result;
  await mongoose.connection.transaction(async (session) => {
    result = await fn(session);
  });
  return result;
}
