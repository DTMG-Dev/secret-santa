'use strict';

const { Schema, model } = require('mongoose');

/**
 * type "exclusion": giver must NOT give to receiver (twoWay -> nor the reverse).
 * type "fixed":     giver MUST give to receiver.
 */
const RuleSchema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    type: { type: String, enum: ['exclusion', 'fixed'], required: true },
    giver: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    receiver: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    twoWay: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = model('Rule', RuleSchema, 'rules');
