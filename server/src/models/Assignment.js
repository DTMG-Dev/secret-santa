'use strict';

const { Schema, model } = require('mongoose');

const AssignmentSchema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    giver: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    receiver: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
  },
  { timestamps: true }
);
AssignmentSchema.index({ event: 1, giver: 1 }, { unique: true });
AssignmentSchema.index({ event: 1, receiver: 1 }, { unique: true });

module.exports = model('Assignment', AssignmentSchema, 'assignments');
