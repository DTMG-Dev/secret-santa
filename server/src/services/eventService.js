'use strict';

const { Event } = require('../models');

/** The app manages a single event; create it lazily. */
async function getEvent() {
  let ev = await Event.findOne().sort({ createdAt: 1 });
  if (!ev) ev = await Event.create({});
  return ev;
}

module.exports = { getEvent };
