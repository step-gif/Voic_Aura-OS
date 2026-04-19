'use client';

import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export default function Home() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const energyLimit = 20;
  const today = new Date().toISOString().split('T')[0];

  const fetchTasks = async () => {
    const { data } = await supabase.from('tasks').select('*').order('due_date', { ascending: true });
    if (data) setTasks(data);
  };

  useEffect(() => {
    fetchTasks();
    if ("Notification" in window) Notification.requestPermission();

    // ⏰ ԱԿՏԻՎ ՀԻՇԵՑՈՒՄՆԵՐԻ ՀԱՄԱԿԱՐԳ
    const interval = setInterval(() => {
      const now = new Date();
      const currentTime = now.getHours().toString().padStart(2, '0') + ":" + now.getMinutes().toString().padStart(2, '0');
      
      tasks.forEach(t => {
        if (t.due_time?.substring(0, 5) === currentTime && t.status !== 'կատարված') {
          new Notification("🔔 AURA OS: ՀԻՇԵՑՈՒՄ", { body: `${t.title}\n${t.description || ''}` });
          const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
          audio.play().catch(() => {});
        }
      });
    }, 60000);

    return () => clearInterval(interval);
  }, [tasks]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      mr.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setIsProcessing(true);
        const fd = new FormData();
        fd.append('audio', blob);
        await fetch('/api/voice', { method: 'POST', body: fd });
        await fetchTasks();
        setIsProcessing(false);
      };
      mr.start();
      setIsRecording(true);
    } catch (err) { alert("Միկրոֆոնը անջատված է:"); }
  };

  const stopRecording = () => { mediaRecorderRef.current?.stop(); setIsRecording(false); };

  const deleteTask = async (id: string) => {
    if (confirm("Ջնջե՞լ այս առաջադրանքը:")) {
      await supabase.from('tasks').delete().eq('id', id);
      fetchTasks();
    }
  };

  // Ստատիստիկա
  const stats = tasks.reduce((acc, t) => {
    acc[t.work_type === 'Main' ? 'Main' : 'Side'] += (t.focus_level || 0);
    if(t.status !== 'կատարված') acc.rev += (Number(t.estimated_revenue) || 0);
    return acc;
  }, { Main: 0, Side: 0, rev: 0 });

  const totalEnergy = stats.Main + stats.Side || 1;
  const currentEnergy = tasks.filter(t => t.due_date === today && t.status !== 'կատարված').reduce((acc, t) => acc + (t.focus_level || 0), 0);

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-10 font-sans bg-[#F9FAFB] min-h-screen">
      {/* HEADER */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-10 gap-8">
        <div>
          <h1 className="text-4xl font-black tracking-tighter text-slate-900 uppercase italic">Aura <span className="text-indigo-600">OS</span></h1>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em]">Business & Productivity Dashboard</p>
        </div>
        <div className="flex gap-6 items-center">
            <div className="text-right">
                <span className="text-[10px] font-black text-slate-400 uppercase">Energy ({currentEnergy}/{energyLimit})</span>
                <div className="flex gap-1 mt-1">
                    {[...Array(energyLimit)].map((_, i) => (
                        <div key={i} className={`w-1.5 h-5 rounded-full ${i < currentEnergy ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                    ))}
                </div>
            </div>
            <button onMouseDown={startRecording} onMouseUp={stopRecording} className={`w-20 h-20 rounded-full flex items-center justify-center shadow-xl transition-all ${isRecording ? 'bg-red-500 animate-pulse scale-110' : 'bg-slate-900 hover:scale-105'}`}>
                <div className="w-2 h-2 rounded-full bg-white" />
            </button>
        </div>
      </header>

      {/* STATS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        <section className="bg-white p-8 rounded-[32px] shadow-sm border border-slate-100 flex flex-col justify-center">
          <div className="flex justify-between items-end mb-4">
              <h2 className="text-xs font-black uppercase text-slate-400 tracking-widest">Energy Audit</h2>
              <span className="text-[10px] font-bold text-indigo-600 uppercase">{Math.round((stats.Main/totalEnergy)*100)}% Core Focus</span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-indigo-600" style={{ width: `${(stats.Main/totalEnergy)*100}%` }} /></div>
        </section>
        <section className="bg-indigo-600 p-8 rounded-[32px] shadow-lg text-white">
          <h2 className="text-xs font-black uppercase text-indigo-200 tracking-widest mb-2">Pipeline Revenue</h2>
          <div className="text-5xl font-black tracking-tighter">${stats.rev.toLocaleString()}</div>
        </section>
      </div>

      {/* GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {tasks.map(task => (
          <div key={task.id} className={`p-6 rounded-[35px] border-l-[6px] bg-white shadow-sm hover:shadow-xl transition-all flex flex-col border-indigo-500 ${task.status === 'կատարված' ? 'opacity-40 grayscale' : ''}`}>
            <div className="flex justify-between items-start mb-4">
              <div className="flex flex-wrap gap-2">
                <span className="text-[9px] font-black uppercase bg-slate-100 px-2 py-1 rounded-md text-slate-500">{task.project_name}</span>
                {task.estimated_revenue > 0 && <span className="text-[9px] font-black uppercase bg-green-100 px-2 py-1 rounded-md text-green-600">${task.estimated_revenue}</span>}
              </div>
              <div className="flex gap-1">
                <button onClick={() => setEditingTask(task)} className="p-1.5 hover:bg-slate-50 rounded-full">✏️</button>
                <button onClick={() => deleteTask(task.id)} className="p-1.5 hover:bg-red-50 text-red-400 rounded-full transition-colors">✕</button>
              </div>
            </div>

            <h3 className="text-lg font-bold text-slate-800 leading-tight mb-2">{task.title}</h3>
            
            {/* DESCRIPTION */}
            <p className="text-[11px] text-slate-500 italic mb-4 border-l-2 border-slate-100 pl-3 leading-relaxed">
              {task.description || "Նկարագրություն չկա"}
            </p>

            {/* CHECKLIST */}
            {task.sub_steps?.length > 0 && (
              <div className="space-y-2 mb-6 bg-slate-50/50 p-4 rounded-2xl flex-1">
                {task.sub_steps.map((step: string, i: number) => (
                  <div key={i} className="flex items-start gap-2 text-[10px] font-bold text-slate-600 uppercase tracking-tighter">
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
                    {step}
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-50 pt-4 mt-auto">
              <div className="flex flex-col">
                 <span className="text-[10px] font-black text-slate-400 uppercase">Reminder</span>
                 <span className="text-xs font-bold text-indigo-600 uppercase tracking-tighter">🔔 {task.due_time || 'ASAP'}</span>
              </div>
              <button onClick={async () => { const s = task.status === 'կատարված' ? 'չսկսված' : 'կատարված'; await supabase.from('tasks').update({ status: s }).eq('id', task.id); fetchTasks(); }} className={`px-5 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${task.status === 'կատարված' ? 'bg-green-500 text-white' : 'bg-slate-900 text-white'}`}>
                {task.status === 'կատարված' ? 'DONE' : 'FINISH'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* MODAL */}
      {editingTask && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[40px] p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-xl font-black mb-6 uppercase text-slate-800 tracking-tight">Խմբագրել</h2>
            <div className="space-y-4">
              <input type="text" value={editingTask.title} onChange={e => setEditingTask({...editingTask, title: e.target.value})} className="w-full p-4 rounded-xl bg-slate-50 border-none font-bold" />
              <textarea value={editingTask.description} onChange={e => setEditingTask({...editingTask, description: e.target.value})} className="w-full p-4 rounded-xl bg-slate-50 border-none text-sm h-24 resize-none" placeholder="Նկարագրություն" />
              <div className="grid grid-cols-2 gap-4">
                <input type="time" value={editingTask.due_time || ''} onChange={e => setEditingTask({...editingTask, due_time: e.target.value})} className="w-full p-3 rounded-xl bg-indigo-50 border-none text-indigo-600 font-bold" />
                <input type="number" value={editingTask.estimated_revenue || 0} onChange={e => setEditingTask({...editingTask, estimated_revenue: Number(e.target.value)})} className="w-full p-3 rounded-xl bg-green-50 border-none text-green-700 font-black text-xs" />
              </div>
            </div>
            <div className="flex gap-3 mt-8">
              <button onClick={() => setEditingTask(null)} className="flex-1 py-4 font-bold text-slate-400 uppercase text-[10px]">Չեղարկել</button>
              <button onClick={async () => { await supabase.from('tasks').update(editingTask).eq('id', editingTask.id); setEditingTask(null); fetchTasks(); }} className="flex-[2] py-4 bg-indigo-600 text-white rounded-xl font-black uppercase text-[10px] shadow-lg shadow-indigo-200">Պահպանել</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}