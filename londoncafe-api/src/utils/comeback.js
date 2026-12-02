// src/utils/comeback.js
//
// Regalo de "vuelve a entrar" (campaña dic-2026): a quien se le marcó
// `comebackGift.eligibleUntil` (script one-off al mandar el push) se le
// acreditan 25 Buddy Coins UNA sola vez la primera vez que inicia sesión
// o abre la app con sesión ya iniciada antes de esa fecha.
//
// Se reclama con un update atómico (claimedAt null -> now) para que dos
// llamadas casi simultáneas (login + /me al abrir) no lo den dos veces, y
// el crédito en Wallet V2 además es idempotente por llave.
const User = require("../models/User");
const { creditBonus } = require("./wallet");
const { sendExpoPushNotification } = require("./push");

async function grantComebackGiftIfEligible(userId) {
  const now = new Date();
  try {
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        "comebackGift.claimedAt": null,
        "comebackGift.eligibleUntil": { $gte: now },
      },
      { $set: { "comebackGift.claimedAt": now } },
      { new: true }
    );
    if (!user) return null;

    const coins = Number(user.comebackGift?.coins || 25);
    const campaign = user.comebackGift?.campaign || "regreso";
    try {
      await creditBonus(String(user._id), {
        coins,
        key: `COMEBACK:${campaign}`,
        reason: `Regalo de regreso (${coins} Buddy Coins)`,
      });
    } catch (err) {
      // Si el Wallet falla, se libera para que se reintente en la próxima apertura.
      await User.updateOne({ _id: user._id }, { $set: { "comebackGift.claimedAt": null } });
      console.log("comebackGift wallet error:", err?.message);
      return null;
    }

    if (user.expoPushToken) {
      sendExpoPushNotification(
        user.expoPushToken,
        "¡Bienvenido de vuelta! 🎁",
        `Ya tienes ${coins} Buddy Coins de regalo en tu cuenta. ¡Te esperamos en London Cafe! ☕`,
        { type: "comeback-gift" }
      ).catch(() => {});
    }
    return coins;
  } catch (err) {
    console.log("comebackGift error:", err?.message);
    return null;
  }
}

module.exports = { grantComebackGiftIfEligible };
