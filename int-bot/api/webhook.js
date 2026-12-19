import { Bot, InlineKeyboard, webhookCallback } from "grammy";
import { createClient } from "@supabase/supabase-js";

const bot = new Bot(process.env.BOT_TOKEN);

function getSupabase() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

// 1. Handle /start (saves user profile and claims referral if ?start=ref_<id>)
bot.command("start", async (ctx) => {
  try {
    const user = ctx.from;
    const payload = ctx.match;
    const supabase = getSupabase();

    // Ensure the user exists in profiles first so claim_referral can update them
    await supabase.from("profiles").upsert(
      {
        telegram_id: user.id,
        first_name: user.first_name || "Student",
        username: user.username || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "telegram_id", ignoreDuplicates: true }
    );

    // Check if opened via an invite link (?start=ref_123456)
    if (payload && payload.startsWith("ref_")) {
      const inviterId = Number(payload.replace("ref_", ""));

      if (!isNaN(inviterId) && inviterId !== user.id) {
        const { data: claimed } = await supabase.rpc("claim_referral", {
          new_user_id: user.id,
          referrer_id: inviterId,
        });

        // If newly claimed, fetch inviter's updated stats and notify them
        if (claimed) {
          const { data: inviter } = await supabase
            .from("profiles")
            .select("referral_count, referral_balance")
            .eq("telegram_id", inviterId)
            .single();

          const totalBal = inviter?.referral_balance ?? 7;
          const totalCount = inviter?.referral_count ?? 1;

          const rewardNote =
            totalBal >= 35
              ? `\n\n🔥 You now have *${totalBal} ETB*! Tap /invite to claim *1 FREE Month of Pro*!`
              : `\n\n💰 Balance: *${totalBal} ETB* (${35 - totalBal} ETB away from a free month).`;

          try {
            await ctx.api.sendMessage(
              inviterId,
              `🎉 *${user.first_name || "A friend"}* joined using your invite link! (+7 ETB earned | Total invites: ${totalCount})${rewardNote}`,
              { parse_mode: "Markdown" }
            );
          } catch (notifyErr) {
            console.log("Could not notify inviter:", notifyErr.message);
          }
        }
      }
    }

    const keyboard = new InlineKeyboard()
      .text("English", "lang_en").text("አማርኛ", "lang_am").row()
      .text("Afaan Oromoo", "lang_om").text("ትግርኛ", "lang_ti");

    await ctx.reply("Choose language", { reply_markup: keyboard });
  } catch (err) {
    await ctx.reply(`❌ Start Error: ${err.message}`);
  }
});

// 2. Show Referral & ETB Balance + Share Link + Claim Free Month Button
async function sendInviteInfo(ctx) {
  try {
    const user = ctx.from;
    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("profiles")
      .select("referral_count, referral_balance")
      .eq("telegram_id", user.id)
      .single();

    if (error && error.code !== "PGRST116") {
      await ctx.reply(`❌ Invite DB Error: ${error.message}`);
      return;
    }

    const count = data?.referral_count || 0;
    const balance = Number(data?.referral_balance || 0);
    const needed = Math.max(0, 35 - balance);

    const botUsername = ctx.me.username;
    const baseDomain = ["https:", "", "t.me"].join("/");
    const inviteLink = baseDomain + "/" + botUsername + "?start=ref_" + user.id;
    const shareBase = [baseDomain, "share", "url"].join("/");
    const shareText = encodeURIComponent(
      "Study for the Ethiopian National Exam with short notes and past papers! Join here:"
    );

    const keyboard = new InlineKeyboard().url(
      "📤 Share Invite Link",
      shareBase + "?url=" + encodeURIComponent(inviteLink) + "&text=" + shareText
    );

    if (balance >= 35) {
      keyboard.row().text("🎉 Claim 1 Free Month (35 ETB)", "claim_free_month");
    }

    const statusText =
      balance >= 35
        ? `✅ *Reward Unlocked!* Claim *1 Free Month (35 ETB value)* below, or use your *${balance} ETB* discount inside the app toward the 200 ETB Annual Plan!`
        : `⏳ Invite *${Math.ceil(needed / 7)} more friend(s)* (${needed} ETB more) to unlock *1 Free Month*!`;

    await ctx.reply(
      `🎁 *Invite Friends & Earn 7 ETB Each*\n\n` +
        `👥 *Total Invites:* ${count}\n` +
        `💰 *Discount Balance:* ${balance} ETB\n` +
        `📌 *Pro Plans:* 35 ETB/month | 200 ETB/year\n\n` +
        `${statusText}\n\n` +
        `🔗 *Your Personal Invite Link:*\n\`${inviteLink}\``,
      {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      }
    );
  } catch (err) {
    await ctx.reply(`❌ Invite Crash: ${err.message}`);
  }
}

bot.command("invite", sendInviteInfo);
bot.callbackQuery("show_invite", async (ctx) => {
  await ctx.answerCallbackQuery();
  await sendInviteInfo(ctx);
});

// 3. Handle "Claim 1 Free Month (35 ETB)" button
bot.callbackQuery("claim_free_month", async (ctx) => {
  try {
    await ctx.answerCallbackQuery();
    const user = ctx.from;
    const supabase = getSupabase();

    const { data: redeemed, error } = await supabase.rpc("redeem_free_month", {
      user_id: user.id,
    });

    if (error) {
      await ctx.reply(`❌ Claim Error: ${error.message}`);
      return;
    }

    if (redeemed) {
      const miniAppUrl = process.env.MINI_APP_URL || "https://example.com";
      const openBtn = new InlineKeyboard().webApp("📘 Open Pro App", miniAppUrl);

      await ctx.reply(
        `🎊 *Congratulations!* 35 ETB was redeemed from your referral balance.\n\n` +
          `⭐ *30 Days of Pro Access* is now active on your account!`,
        { parse_mode: "Markdown", reply_markup: openBtn }
      );
    } else {
      await ctx.reply("❌ You need at least *35 ETB* (5 invites) to claim a free month.", {
        parse_mode: "Markdown",
      });
    }
  } catch (err) {
    await ctx.reply(`❌ Claim Crash: ${err.message}`);
  }
});

// 4. Handle language selection and send welcome card
bot.callbackQuery(/^lang_/, async (ctx) => {
  try {
    await ctx.answerCallbackQuery();
    const lang = ctx.callbackQuery.data;
    const user = ctx.from;
    const firstName = user.first_name || "Student";

    const miniAppUrl = process.env.MINI_APP_URL || "https://example.com";
    const bannerUrl = process.env.WELCOME_BANNER_URL;
    const supabase = getSupabase();

    const { error } = await supabase.from("profiles").upsert(
      {
        telegram_id: user.id,
        first_name: firstName,
        username: user.username || null,
        language: lang,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "telegram_id" }
    );

    if (error) {
      await ctx.reply(`❌ Supabase Error: ${error.message}`);
      return;
    }

    const content = {
      lang_en: {
        button: "📘 Start studying",
        inviteBtn: "🎁 Invite Friends (Earn 7 ETB)",
        caption: `Welcome, ${firstName}! 👋\n\nEverything you need for the national exam, in one place:\n\n📘 Short notes for every unit, Grades 9 to 12\n📝 Real past national exam questions with worked answers\n⏱️ Practise at your own pace or sit a timed exam\n🎯 See which units the exam asks most\n📈 Track your progress, unit by unit\n\nTap the button below to start.`,
      },
      lang_am: {
        button: "📘 ማጥናት ጀምር",
        inviteBtn: "🎁 ጓደኞችን ይጋብዙ (7 ብር ያግኙ)",
        caption: `እንኳን ደህና መጡ፣ ${firstName}! 👋\n\nለብሔራዊ ፈተና የሚያስፈልግዎት ነገር ሁሉ በአንድ ቦታ:\n\n📘 ከ9ኛ እስከ 12ኛ ክፍል የእያንዳንዱ ምዕራፍ አጫጭር ማስታወሻዎች\n📝 ያለፉ ብሔራዊ ፈተና ጥያቄዎች ከዝርዝር መልሶች ጋር\n⏱️ በራስዎ ፍጥነት ይለማመዱ ወይም በሰዓት የተገደበ ፈተና ይውሰዱ\n🎯 በፈተናው ላይ በብዛት የሚጠየቁ ምዕራፎችን ይመልከቱ\n📈 እድገትዎን በየምዕራፉ ይከታተሉ\n\nለመጀመር ከታች ያለውን ቁልፍ ይጫኑ።`,
      },
      lang_om: {
        button: "📘 Qo'annoo jalqabi",
        inviteBtn: "🎁 Hiriyoota Afeeri (ETB 7 Argadhu)",
        caption: `Baga nagaan dhuftan, ${firstName}! 👋\n\nWanti qormaata biyyaalessaaf si barbaachisu hundi iddoo tokkotti:\n\n📘 Yaadannoo gabaabaa kutaa 9 hanga 12\n📝 Gaaffilee qormaata biyyaalessaa darban deebii isaanii waliin\n⏱️ Saffisa keetiin shaakali ykn qormaata sa'aatiin daangeffame fudhadhu\n🎯 Boqonnaawwan qormaata irratti irra deddeebiin gaafataman ilaali\n📈 Fooyya'iinsa kee boqonnaa boqonnaadhaan hordofi\n\nJalqabuuf qabduu armaan gadii tuqi.`,
      },
      lang_ti: {
        button: "📘 መጽናዕቲ ጀምር",
        inviteBtn: "🎁 ኣዕሩኽ ዓድሙ (7 ብር ረኸቡ)",
        caption: `እንቋዕ ብደሓን መጻእኩም፣ ${firstName}! 👋\n\nንሃገራዊ ፈተና ዘድልየኩም ኩሉ ኣብ ሓደ ቦታ:\n\n📘 ካብ 9ይ ክሳብ 12ይ ክፍሊ ሓጸርቲ መዘኻኸሪታት\n📝 ዝሓለፉ ሃገራዊ ፈተና ሕቶታት ምስ መብርሂ መልስታቶም\n⏱️ ብናይ ባዕልኹም ፍጥነት ተለማመዱ ወይ ብሰዓት ዝተገደበ ፈተና ውሰዱ\n🎯 ኣብ ፈተና ብብዝሒ ዝሕተቱ ምዕራፋት ርኣዩ\n📈 ምዕባለኹም ብምዕራፍ ተኸታተሉ\n\nንምጅማር ኣብ ታሕቲ ዘሎ መጠወቒ ጠውቑ።`,
      },
    };

    const selected = content[lang] || content.lang_en;

    const launchKeyboard = new InlineKeyboard()
      .webApp(selected.button, `${miniAppUrl}?lang=${lang}`)
      .row()
      .text(selected.inviteBtn, "show_invite");

    await ctx.deleteMessage();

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
