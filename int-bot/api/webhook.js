bot.callbackQuery(/^lang_/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const lang = ctx.callbackQuery.data;
  const user = ctx.from;

  const { error } = await supabase.from("profiles").upsert({
    telegram_id: user.id,
    first_name: user.first_name,
    language: lang,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    await ctx.reply(`❌ Database Error: ${error.message}\nDetails: ${error.details || "None"}`);
    return;
  }

  const messages = {
    lang_en: "Welcome! Tap below to open the study app.",
    lang_am: "እንኳን ደህና መጡ! መተግበሪያውን ለመክፈት ከታች ይጫኑ።",
    lang_om: "Baga nagaan dhuftan! Appii banuuf gadi tuqaa.",
    lang_ti: "እንቋዕ ብደሓን መጻእኩም! ነቲ መተግበሪ ንምኽፋት ኣብ ታሕቲ ጠውቑ።",
  };

  const launchKeyboard = new InlineKeyboard().webApp(
    "Open App 🚀",
    `${MINI_APP_URL}?lang=${lang}`
  );

  await ctx.editMessageText(messages[lang] || messages.lang_en, {
    reply_markup: launchKeyboard,
  });
});
