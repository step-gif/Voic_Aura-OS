import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

// Օգնող ֆունկցիա՝ Telegram-ում պատասխան գրելու համար
const sendMessage = async (chatId: number, text: string) => {
  await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
};

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = body.message;

    // Եթե հաղորդագրություն չկա կամ ձայնային չէ
    if (!message || (!message.voice && !message.audio)) {
      if (message?.chat?.id) {
         await sendMessage(message.chat.id, "🤖 Ողջույն: Ես քո անձնական AI Task Manager-ն եմ: Խնդրում եմ ուղարկել ինձ միայն *ձայնային հաղորդագրություն*, և ես այն կավելացնեմ բազայում:");
      }
      return NextResponse.json({ success: true }); 
    }

    const chatId = message.chat.id;
    const fileId = message.voice ? message.voice.file_id : message.audio.file_id;

    // ՓՈՒԼ 1: Տեղեկություն ստանալ ֆայլի մասին
    const fileRes = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fileId}`);
    const fileData = await fileRes.json();
    if (!fileData.ok) throw new Error("Չհաջողվեց ստանալ ֆայլը Telegram-ից");

    // ՓՈՒԼ 2: Ներբեռնել ձայնագրությունը
    const filePath = fileData.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;
    const audioRes = await fetch(fileUrl);
    const audioBlob = await audioRes.blob();

    // ՓՈՒԼ 3: Ձայնի ճանաչում Groq-ով (Speech-to-Text)
    const groqFormData = new FormData();
    groqFormData.append('file', audioBlob, 'voice.ogg');
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('language', 'hy');

    const groqResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${GROQ_API_KEY}` },
      body: groqFormData
    });

    if (!groqResponse.ok) throw new Error("Ձայնի ճանաչման սխալ");
    const { text: transcribedText } = await groqResponse.json();

    // ՓՈՒԼ 4: AI Վերլուծություն Groq LLaMA 3.3-ով
    const systemPrompt = `
      Դու պրոֆեսիոնալ Task Manager ես: Վերլուծիր օգտատիրոջ հայերեն տեքստը և վերադարձրու ՄԻԱՅՆ ճշգրիտ JSON օբյեկտ:
      Կառուցվածքը պետք է լինի խիստ հետևյալը.
      {
        "title": "Առաջադրանքի հստակ անվանումը",
        "priority": "բարձր" կամ "միջին" կամ "ցածր",
        "estimated_minutes": Թիվ (մոտավոր տևողությունը րոպեներով, օրինակ՝ 45),
        "due_date": "YYYY-MM-DD"
      }
    `;

    const llmResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: transcribedText }
        ],
        response_format: { type: "json_object" }
      })
    });

    if (!llmResponse.ok) throw new Error("Տեքստի վերլուծման սխալ");
    const llmData = await llmResponse.json();
    const taskData = JSON.parse(llmData.choices[0].message.content);

    // ՓՈՒԼ 5: Պահպանել Supabase բազայում
    // ՓՈՒԼ 5: Պահպանել Supabase բազայում
    const { error } = await supabase
      .from('tasks')
      .insert([{
        title: taskData.title,
        priority: taskData.priority,
        estimated_minutes: taskData.estimated_minutes,
        due_date: taskData.due_date,
        status: 'չսկսված' // Հստակ նշում ենք կարգավիճակը
        // creator_id-ն ժամանակավորապես հեռացնում ենք, որ սխալ չտա
      }]);

    if (error) {
      console.error("Supabase-ի սխալ:", error);
      throw error;
    }

    // ՓՈՒԼ 6: Հաստատող հաղորդագրություն գրել օգտատիրոջը
    const successMsg = `✅ Գործը հաջողությամբ պահպանվեց կայքում!\n\n📌 Խնդիր: ${taskData.title}\n⏱ Տևողություն: ${taskData.estimated_minutes} րոպե\n🔥 Կարևորություն: ${taskData.priority}`;
    await sendMessage(chatId, successMsg);

    // Telegram-ին միշտ 200 ենք վերադարձնում
    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error('Telegram Webhook Սխալ:', error);
    return NextResponse.json({ success: true }); 
  }
}