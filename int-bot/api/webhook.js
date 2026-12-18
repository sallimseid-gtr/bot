import { Bot, InlineKeyboard, webhookCallback } from "grammy";
import { createClient } from "@supabase/supabase-js";

const bot = new Bot(process.env.BOT_TOKEN);

// 1. Handle /start command
bot.command("start", async (ctx) => {
  const keyboard = new InlineKeyboard()
    .text("English", "lang_en").text("አማርኛ", "lang_am").row()
    .text("Afaan Oromoo", "lang_om").text("ትግርኛ", "lang_ti");

  await ctx.reply("Choose language", { reply_markup: keyboard });
});

// 2. Handle language button clicks safely
bot.callbackQuery(/^lang_/, async (ctx) => {
  try {
    await ctx.answerCallbackQuery();
    const lang = ctx.callbackQuery.data;
    const user = ctx.from;

    // Connect to Supabase inside try/catch so missing env vars never crash with 500
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const miniAppUrl = process.env.MINI_APP_URL || "https://example.com";

    if (!supabaseUrl || !supabaseKey) {
      await ctx.reply("❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Vercel!");
      return;
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { error } = await supabase.from("profiles").upsert({
      telegram_id: user.id,
      first_name: user.first_name,
      language: lang,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      await ctx.reply(`❌ Supabase Error: ${error.message}`);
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
      `${miniAppUrl}?lang=${lang}`
    );

    await ctx.editMessageText(messages[lang] || messages.lang_en, {
      reply_markup: launchKeyboard,
    });
  } catch (err) {
    await ctx.reply(`❌ Code Crash: ${err.message}`);
  }
});

export default webhookCallback(bot, "http");
