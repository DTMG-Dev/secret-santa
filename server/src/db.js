'use strict';

const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  return mongoose.connection;
}

module.exports = { connect, mongoose };
