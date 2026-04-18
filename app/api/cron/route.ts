import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic'; // Սա Vercel-ին ստիպում է միշտ թարմ տվյալներ կարդալ

export async function GET() {
  try {
    const now = new Date();
    // Հայաստանի ժամանակը (UTC+4)
    const amTime = new Date(now.getTime() + (4 * 60 * 60 * 1000));
    
    const today = amTime.toISOString().split('T')[0];
    const currentTime = amTime.toISOString().split('T')[1].substring(0, 5); 

    // Փնտրում ենք այսօրվա գործերը, որոնց ժամը հասել է
    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('status', 'չսկսված')
      .eq('due_date', today)
      .lte('due_time', currentTime)
      .is('reminder_sent', null);

    if (error) throw error;

    const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({ success: true, message: "No tasks found for this time" });
    }

    for (const task of (tasks as any[])) {
      if (task.telegram_chat_id) {
        const message = `⏰ *ՀԻՇԵՑՈՒՄ!*\n\n📌 *${task.title}*\n📝 ${task.description || 'Նկարագրություն չկա'}\n\n🔥 Կարևորություն՝ ${task.priority}`;

        const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: task.telegram_chat_id,
            text: message,
            parse_mode: 'Markdown',
          }),
        });

        if (res.ok) {
          await supabase.from('tasks').update({ reminder_sent: true }).eq('id', task.id);
        }
      }
    }

    return NextResponse.json({ success: true, sent: tasks.length });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}