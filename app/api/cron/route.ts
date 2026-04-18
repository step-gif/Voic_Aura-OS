import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET(req: Request) {
  // Անվտանգության ստուգում Vercel Cron-ի համար
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}` && process.env.NODE_ENV === 'production') {
    return new Response('Unauthorized', { status: 401 });
  }

  try {
    const today = new Date().toISOString().split('T')[0];

    // Ստանում ենք այսօրվա չկատարված գործերը և դրանց հետ կապված Telegram ID-ները
    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('*, profiles(telegram_chat_id)')
      .eq('status', 'չսկսված')
      .eq('due_date', today);

    if (error) throw error;

    const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

    // Շրջանցում ենք TypeScript-ի խիստ ստուգումը Build-ի ժամանակ
    for (const task of (tasks as any[])) {
      const chatId = task.profiles?.telegram_chat_id;

      if (chatId) {
        const message = `🔔 *Առավոտյան հիշեցում:*\n\n📌 ${task.title}\n⏱ Տևողություն: ${task.estimated_minutes} րոպե\n🔥 Կարևորություն: ${task.priority}`;

        await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: message,
            parse_mode: 'Markdown',
          }),
        });
      }
    }

    return NextResponse.json({ 
      success: true, 
      processed_tasks: tasks?.length || 0 
    });

  } catch (error: any) {
    console.error('Cron Job սխալ:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}