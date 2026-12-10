
require("dotenv").config();

const { Telegraf } = require("telegraf");

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID;

if (!BOT_TOKEN) {
  console.error("ERROR: BOT_TOKEN missing in .env");
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

// START COMMAND
bot.start((ctx) => {
  ctx.reply(
    "👑 Welcome to VALA RAJADAHANA!\n\n" +
    "🎬 Send me a video to get its Telegram File ID.\n\n" +
    "Commands:\n" +
    "/start - Start bot\n" +
    "/help - Help\n" +
    "/myid - Get your Telegram ID\n" +
    "/testchannel - Test channel connection"
  );
});

// HELP COMMAND
bot.help((ctx) => {
  ctx.reply(
    "👑 VALA RAJADAHANA BOT HELP\n\n" +
    "1. Send a video to this bot.\n" +
    "2. Bot will return its File ID.\n" +
    "3. Copy that ID into your Admin Dashboard.\n\n" +
    "Use /myid to get your Telegram ID."
  );
});

// GET USER CHAT ID
bot.command("myid", (ctx) => {
  ctx.reply(`Your Telegram Chat ID:\n${ctx.chat.id}`);
});

// TEST PRIVATE CHANNEL
bot.command("testchannel", async (ctx) => {
  try {
    if (!CHANNEL_ID) {
      return ctx.reply("CHANNEL_ID is missing in .env");
    }

    await bot.telegram.sendMessage(
      CHANNEL_ID,
      "👑 VALA RAJADAHANA BOT CONNECTED SUCCESSFULLY!"
    );

    ctx.reply("✅ Test message sent to your channel!");
  } catch (error) {
    console.error("Channel error:", error.message);
    ctx.reply("❌ Channel test failed. Check bot admin permissions and CHANNEL_ID.");
  }
});

// RECEIVE VIDEO AND RETURN FILE ID
bot.on("video", async (ctx) => {
  try {
    const video = ctx.message.video;

    await ctx.reply(
      "✅ VIDEO RECEIVED!\n\n" +
      "👑 VALA RAJADAHANA\n\n" +
      "📌 Telegram File ID:\n\n" +
      video.file_id +
      "\n\nCopy this ID into your Admin Dashboard."
    );

    console.log("Video received. File ID:", video.file_id);
  } catch (error) {
    console.error("Video error:", error.message);
    ctx.reply("❌ Could not process video.");
  }
});

// RECEIVE DOCUMENT VIDEOS
bot.on("document", async (ctx) => {
  const document = ctx.message.document;

  if (document.mime_type && document.mime_type.startsWith("video/")) {
    await ctx.reply(
      "📌 Video File ID:\n\n" +
      document.file_id
    );

    console.log("Document video File ID:", document.file_id);
  }
});

// ERROR HANDLING
bot.catch((error, ctx) => {
  console.error("Bot error:", error);
});

// START BOT
bot.launch()
  .then(() => {
    console.log("👑 VALA RAJADAHANA BOT IS RUNNING!");
  })
  .catch((error) => {
    console.error("Bot startup error:", error);
  });

// STOP BOT SAFELY
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
