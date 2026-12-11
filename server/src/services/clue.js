'use strict';

const { Types } = require('mongoose');
const { SantaUser } = require('../models/SantaUser');
const { getSettings } = require('../models/Setting');

/**
 * A clue about who is buying a gift for the person with this code: their Secret
 * Santa's funny title, plus the quote once the admin switches quotes on.
 * Never includes the Santa's name, email or code. `drawn` is false while
 * nobody has drawn this person yet (draws happen when people reveal).
 */
async function clueFor(code) {
  const id = new Types.ObjectId(String(code));
  const santa = await SantaUser.findOne({ santaKey: id }, { _id: 0, funnyTitle: 1, guessQuote: 1 }).lean();
  if (!santa) return { drawn: false, title: null, quote: null };
  const { showQuoteClue } = await getSettings();
  return {
    drawn: true,
    title: santa.funnyTitle || null,
    quote: showQuoteClue ? santa.guessQuote || null : null,
  };
}

module.exports = { clueFor };
