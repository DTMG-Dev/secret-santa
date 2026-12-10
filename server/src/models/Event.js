'use strict';

const { Schema, model } = require('mongoose');

/** The app runs a single event; this collection holds one document. */
const EventSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120, default: 'Secret Santa' },
    budget: { type: String, trim: true, maxlength: 60, default: '' },
    exchangeDate: { type: Date, default: null },
    message: { type: String, trim: true, maxlength: 1000, default: '' },
    options: {
      noMutual: { type: Boolean, default: true },
      avoidSameTeam: { type: Boolean, default: false },
    },
    drawn: { type: Boolean, default: false },
    drawLocked: { type: Boolean, default: false },
    // Set when participants/rules change after a draw (draw no longer reflects them).
    drawStale: { type: Boolean, default: false },
    lastDrawAt: { type: Date, default: null },
    // Audit: when draws were run (timestamps only, never the result).
    drawLog: { type: [Date], default: [] },
  },
  { timestamps: true }
);

module.exports = model('Event', EventSchema, 'events');
