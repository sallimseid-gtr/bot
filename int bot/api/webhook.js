
import { Bot, InlineKeyboard, webhookCallback } from "grammy";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const bot = new Bot(process.env.BOT_TOKEN);
const MINI_APP_URL = process.env.MINI_APP_URL;

// 1. Show 2x2 language menu on /start
bot.command("start", async (ctx) => {
  const keyboard = new InlineKeyboard()
    .text("English", "lang_en").text("አማርኛ", "lang_am").row()
    .text("Afaan Oromoo", "lang_om").text("ትግርኛ", "lang_ti");

  await ctx.reply("Choose language", { reply_markup: keyboard });
});

// 2. Save language to Supabase and show Mini App button
bot.callbackQuery(/^lang_/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const lang = ctx.callbackQuery.data;
  const user = ctx.from;

  await supabase.from("profiles").upsert({
    telegram_id: user.id,
    first_name: user.first_name,
    language: lang,
    updated_at: new Date().toISOString(),
  });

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

export default webhookCallback(bot, "http");
