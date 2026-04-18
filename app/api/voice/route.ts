import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get('audio') as Blob;
    const userId = formData.get('user_id') as string;

    if (!audioFile) {
      return NextResponse.json({ error: 'Ձայնային ֆայլը բացակայում է' }, { status: 400 });
    }

    const groqApiKey = process.env.GROQ_API_KEY;

    // ՓՈՒԼ 1: Speech-to-Text (Groq Whisper)
    const groqFormData = new FormData();
    groqFormData.append('file', audioFile, 'audio.webm');
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('language', 'hy');

    const groqResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${groqApiKey}` },
      body: groqFormData
    });

    if (!groqResponse.ok) {
       const errorText = await groqResponse.text();
       console.error("--- GROQ ԻՐԱԿԱՆ ՍԽԱԼԸ ---", errorText);
       throw new Error(`Groq API մերժում. տես տերմինալը`);
    }
    
    const { text: transcribedText } = await groqResponse.json();

    // ՓՈՒԼ 2: AI Վերլուծություն (ՆՈՐ ՄՈԴԵԼ: LLaMA 3.3 Versatile)
    const systemPrompt = `
      Դու պրոֆեսիոնալ Task Manager ես: Վերլուծիր օգտատիրոջ հայերեն տեքստը և վերադարձրու ՄԻԱՅՆ ճշգրիտ JSON օբյեկտ:
      Կառուցվածքը պետք է լինի խիստ հետևյալը.
      {
        "title": "Առաջադրանքի հստակ անվանումը",
        "priority": "բարձր" կամ "միջին" կամ "ցածր",
        "estimated_minutes": Թիվ (մոտավոր տևողությունը րոպեներով, օրինակ՝ 45),
        "due_date": "YYYY-MM-DD" (եթե օր չի նշվում, դիր այսօրվա ամսաթիվը)
      }
    `;

    const llmResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${groqApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile', // <-- ՆՈՐ ՄՈԴԵԼԸ ԱՅՍՏԵՂ Է
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: transcribedText }
        ],
        response_format: { type: "json_object" }
      })
    });

    if (!llmResponse.ok) {
      const llmErrorText = await llmResponse.text();
      console.error("--- GROQ ՏԵՔՍՏԻ ՍԽԱԼ ---", llmErrorText);
      throw new Error(`Տեքստի վերլուծման սխալ. տես տերմինալը`);
    }

    const llmData = await llmResponse.json();
    const taskData = JSON.parse(llmData.choices[0].message.content);

    // ՓՈՒԼ 2.5: Ծանրաբեռնվածության Վերլուծություն (ՆՈՐ ՄՈԴԵԼ: LLaMA 3.3 Versatile)
    let aiWarning = null;

    if (userId && taskData.due_date) {
      const { data: todayTasks } = await supabase
        .from('tasks')
        .select('title, estimated_minutes, priority')
        .eq('creator_id', userId)
        .eq('status', 'չսկսված')
        .like('due_date', `${taskData.due_date}%`);

      let totalMinutes = taskData.estimated_minutes || 30;
      const currentTasksList = todayTasks?.map(t => {
        totalMinutes += (t.estimated_minutes || 0);
        return `- ${t.title} (${t.estimated_minutes} րոպե, ${t.priority})`;
      }).join('\n') || '';

      if (totalMinutes > 480) {
        const coachPrompt = `
          Դու հոգատար Productivity Coach ես: Օգտատերը պլանավորել է գործեր, որոնք ընդհանուր կտևեն ${totalMinutes} րոպե (գերծանրաբեռնվածություն):
          Ահա նրա գործերի ցանկը.
          ${currentTasksList}
          Նոր ավելացրած գործը. ${taskData.title}

          Շատ կարճ (մաքսիմում 2 նախադասություն), հայերենով զգուշացրու նրան հոգնածության (Burnout) վտանգի մասին և առաջարկիր որևէ գործ տեղափոխել վաղը:
        `;

        const coachResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
             'Authorization': `Bearer ${groqApiKey}`,
             'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile', // <-- ՆՈՐ ՄՈԴԵԼԸ ՆԱԵՎ ԱՅՍՏԵՂ Է
            messages: [{ role: 'user', content: coachPrompt }]
          })
        });
        
        if (coachResponse.ok) {
            const coachData = await coachResponse.json();
            aiWarning = coachData.choices[0].message.content;
        }
      }
    }

    // ՓՈՒԼ 3: Պահպանում Supabase-ում
    const { data, error } = await supabase
      .from('tasks')
      .insert([{
        title: taskData.title,
        priority: taskData.priority,
        estimated_minutes: taskData.estimated_minutes,
        due_date: taskData.due_date,
        creator_id: userId
      }])
      .select();

    if (error) throw error;

    return NextResponse.json({ success: true, task: data[0], warning: aiWarning });

  } catch (error: any) {
    console.error('Error in Voice API:', error);
    return NextResponse.json({ error: error.message || 'Սերվերի խափանում ձայնը մշակելիս' }, { status: 500 });
  }
}