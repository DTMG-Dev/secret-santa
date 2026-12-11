'use strict';

const { Types } = require('mongoose');
const { SantaUser } = require('../models/SantaUser');
const { getSettings } = require('../models/Setting');

/**
 * A clue about who is buying a gift for the person with this code: their Secret
 * Santa's funny title and quote. Null (no clue at all) while the admin's
 * "Show Santa clues" switch is off. Never includes the Santa's name, email or
 * code. `drawn` is false while nobody has drawn this person yet (draws happen
 * when people reveal).
 */
async function clueFor(code) {
  const { showQuoteClue } = await getSettings();
  if (!showQuoteClue) return null;
  const id = new Types.ObjectId(String(code));
  const santa = await SantaUser.findOne({ santaKey: id }, { _id: 0, funnyTitle: 1, guessQuote: 1 }).lean();
  if (!santa) return { drawn: false, title: null, quote: null };
  return { drawn: true, title: santa.funnyTitle || null, quote: santa.guessQuote || null };
}

module.exports = { clueFor };
