'use strict';

const { Schema, model } = require('mongoose');

/** App-wide switches, one document per key (`_id`). */
const SettingSchema = new Schema(
  {
    _id: { type: String },
    // Show each person a clue about their own Secret Santa (funny title and quote).
    showQuoteClue: { type: Boolean, default: false },
  },
  { versionKey: false }
);

const Setting = model('Setting', SettingSchema, 'settings');
const SETTINGS_ID = 'app';

async function getSettings() {
  const s = await Setting.findById(SETTINGS_ID).lean();
  return { showQuoteClue: Boolean(s && s.showQuoteClue) };
}

async function updateSettings(patch) {
  const s = await Setting.findByIdAndUpdate(SETTINGS_ID, { $set: patch }, { upsert: true, returnDocument: 'after' }).lean();
  return { showQuoteClue: Boolean(s.showQuoteClue) };
}

module.exports = { Setting, getSettings, updateSettings };
