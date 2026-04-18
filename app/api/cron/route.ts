import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Օգտագործում ենք Admin Client-ը՝ բոլոր օգտատերերի տվյալներին հասանելիություն ունենալու համար
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const TELEGRAM_API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`;

export async function GET(req: Request) {
  try {
    // 1. Ստանում ենք այն առաջադրանքները, որոնք ավարտված չեն 
    // և ունեն Chat ID կցված իրենց ստեղծողի պրոֆիլում
    const { data: tasks, error } = await supabaseAdmin
      .from('tasks')
      .select(`
        id,
        title,
        status,
        due_date,
        profiles!inner(telegram_chat_id)
      `)
      .neq('status', 'ավարտված'); 

    if (error) throw error;

    let messagesSent = 0;

    // 2. Անցնում ենք առաջադրանքների վրայով և վերլուծում ժամանակը
    for (const task of tasks) {
      // Եթե առաջադրանքն ունի due_date (վերջնաժամկետ), ստուգում ենք այն
      // Այս օրինակում մենք ուղարկում ենք, եթե հիշեցումը ակտուալ է (կարող ես փոխել տրամաբանությունը)
      const chatId = task.profiles?.telegram_chat_id;
      
      if (chatId) {
        // Ձևավորում ենք նամակը
        const messageText = `🔔 <b>Հիշեցում:</b>\n\n📌 <b>Առաջադրանք:</b> ${task.title}\n📊 <b>Կարգավիճակ:</b> ${task.status}\n\n<i>Խնդրում ենք չմոռանալ ավարտել սա:</i>`;

        // 3. Ուղարկում ենք Telegram
        await fetch(TELEGRAM_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: messageText,
            parse_mode: 'HTML'
          })
        });

        messagesSent++;
      }
    }

    return NextResponse.json({ success: true, messagesSent });

  } catch (error) {
    console.error('Reminder Error:', error);
    return NextResponse.json({ error: 'Սխալ հիշեցումներ ուղարկելիս' }, { status: 500 });
  }
}