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

// 2. Handle language selection and send the welcome banner card
bot.callbackQuery(/^lang_/, async (ctx) => {
  try {
    await ctx.answerCallbackQuery();
    const lang = ctx.callbackQuery.data;
    const user = ctx.from;
    const firstName = user.first_name || "Student";

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const miniAppUrl = process.env.MINI_APP_URL || "https://example.com";
    const bannerUrl = process.env.WELCOME_BANNER_URL;

    if (!supabaseUrl || !supabaseKey) {
      await ctx.reply("❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Vercel!");
      return;
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { error } = await supabase.from("profiles").upsert({
      telegram_id: user.id,
      first_name: firstName,
      language: lang,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      await ctx.reply(`❌ Supabase Error: ${error.message}`);
      return;
    }

    const content = {
      lang_en: {
        button: "📘 Start studying",
        caption: `Welcome, ${firstName}! 👋\n\nEverything you need for the national exam, in one place:\n\n📘 Short notes for every unit, Grades 9 to 12\n📝 Real past national exam questions with worked answers\n⏱️ Practise at your own pace or sit a timed exam\n🎯 See which units the exam asks most\n📈 Track your progress, unit by unit\n\nTap the button below to start.`,
      },
      lang_am: {
        button: "📘 ማጥናት ጀምር",
        caption: `እንኳን ደህና መጡ፣ ${firstName}! 👋\n\nለብሔራዊ ፈተና የሚያስፈልግዎት ነገር ሁሉ በአንድ ቦታ:\n\n📘 ከ9ኛ እስከ 12ኛ ክፍል የእያንዳንዱ ምዕራፍ አጫጭር ማስታወሻዎች\n📝 ያለፉ ብሔራዊ ፈተና ጥያቄዎች ከዝርዝር መልሶች ጋር\n⏱️ በራስዎ ፍጥነት ይለማመዱ ወይም በሰዓት የተገደበ ፈተና ይውሰዱ\n🎯 በፈተናው ላይ በብዛት የሚጠየቁ ምዕራፎችን ይመልከቱ\n📈 እድገትዎን በየምዕራፉ ይከታተሉ\n\nለመጀመር ከታች ያለውን ቁልፍ ይጫኑ።`,
      },
      lang_om: {
        button: "📘 Qo'annoo jalqabi",
        caption: `Baga nagaan dhuftan, ${firstName}! 👋\n\nWanti qormaata biyyaalessaaf si barbaachisu hundi iddoo tokkotti:\n\n📘 Yaadannoo gabaabaa kutaa 9 hanga 12\n📝 Gaaffilee qormaata biyyaalessaa darban deebii isaanii waliin\n⏱️ Saffisa keetiin shaakali ykn qormaata sa'aatiin daangeffame fudhadhu\n🎯 Boqonnaawwan qormaata irratti irra deddeebiin gaafataman ilaali\n📈 Fooyya'iinsa kee boqonnaa boqonnaadhaan hordofi\n\nJalqabuuf qabduu armaan gadii tuqi.`,
      },
      lang_ti: {
        button: "📘 መጽናዕቲ ጀምር",
        caption: `እንቋዕ ብደሓን መጻእኩም፣ ${firstName}! 👋\n\nንሃገራዊ ፈተና ዘድልየኩም ኩሉ ኣብ ሓደ ቦታ:\n\n📘 ካብ 9ይ ክሳብ 12ይ ክፍሊ ሓጸርቲ መዘኻኸሪታት\n📝 ዝሓለፉ ሃገራዊ ፈተና ሕቶታት ምስ መብርሂ መልስታቶም\n⏱️ ብናይ ባዕልኹም ፍጥነት ተለማመዱ ወይ ብሰዓት ዝተገደበ ፈተና ውሰዱ\n🎯 ኣብ ፈተና ብብዝሒ ዝሕተቱ ምዕራፋት ርኣዩ\n📈 ምዕባለኹም ብምዕራፍ ተኸታተሉ\n\nንምጅማር ኣብ ታሕቲ ዘሎ መጠወቒ ጠውቑ።`,
      },
    };

    const selected = content[lang] || content.lang_en;

    const launchKeyboard = new InlineKeyboard().webApp(
      selected.button,
      `${miniAppUrl}?lang=${lang}`
    );

    await ctx.deleteMessage();

    // If WELCOME_BANNER_URL is set, send photo + caption; otherwise send text card so it never fails
    if (bannerUrl) {
      await ctx.replyWithPhoto(bannerUrl, {
        caption: selected.caption,
        reply_markup: launchKeyboard,
      });
    } else {
      await ctx.reply(selected.caption, {
        reply_markup: launchKeyboard,
      });
    }
  } catch (err) {
    await ctx.reply(`❌ Code Crash: ${err.message}`);
  }
});

export default webhookCallback(bot, "http");
