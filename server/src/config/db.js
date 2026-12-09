const mongoose = require('mongoose');

async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log(`[db] connected to ${mongoose.connection.name}`);

  /* Build the indexes declared in the schemas (the unique email index and the
     TTL index on OTPs). Without this the first duplicate email would slip
     through until Mongo got round to building the index. */
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).init()));
  return mongoose.connection;
}

module.exports = { connectDB };
