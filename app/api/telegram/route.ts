import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = body.message;

    if (!message || (!message.voice && !message.audio)) return NextResponse.json({ success: true });

    const chatId = message.chat.id;
    const fileId = message.voice ? message.voice.file_id : message.audio.file_id;

    // 1. Ստանալ ձայնը Telegram-ից
    const fileRes = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileId}`);
    const fileData = await fileRes.json();
    const audioRes = await fetch(`https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${fileData.result.file_path}`);
    const audioBlob = await audioRes.blob();

    // 2. Ձայնը տեքստի
    const groqFormData = new FormData();
    groqFormData.append('file', audioBlob, 'voice.ogg');
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('language', 'hy');

    const sttRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${GROQ_API_KEY}` },
      body: groqFormData
    });
    const { text: transcribedText } = await sttRes.json();

    // 3. Մանրամասն AI Վերլուծություն
    const systemPrompt = `
      Դու պրոֆեսիոնալ Architect օգնական ես: Ստեղծիր ՄԱՆՐԱՄԱՍՆ առաջադրանք JSON ձևաչափով:
      {
        "title": "...",
        "description": "Մանրամասն նկարագրություն կետերով...",
        "priority": "բարձր/միջին/ցածր",
        "estimated_minutes": 30,
        "due_date": "YYYY-MM-DD",
        "due_time": "HH:MM" (եթե նշված է, այլապես null)
      }
    `;

    const llmRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: transcribedText }],
        response_format: { type: "json_object" }
      })
    });

    const llmData = await llmRes.json();
    const taskData = JSON.parse(llmData.choices[0].message.content);

    // 4. Պահպանում (Ներառյալ telegram_chat_id և due_time)
    const { error } = await supabase.from('tasks').insert([{
      title: taskData.title,
      description: taskData.description,
      priority: taskData.priority,
      estimated_minutes: taskData.estimated_minutes,
      due_date: taskData.due_date,
      due_time: taskData.due_time, // Նոր դաշտ
      telegram_chat_id: chatId.toString(),
      status: 'չսկսված'
    }]);

    if (error) throw error;

    // 5. Հաստատում Telegram-ում
    const timeInfo = taskData.due_time ? `\n⏰ Ժամը՝ ${taskData.due_time}` : '';
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `✅ *Առաջադրանքը պահպանված է*\n\n📌 *${taskData.title}*\n📝 ${taskData.description}\n\n📅 Ամսաթիվ: ${taskData.due_date}${timeInfo}\n🔥 Կարևորություն: ${taskData.priority}`,
        parse_mode: 'Markdown'
      })
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ success: true });
  }
}