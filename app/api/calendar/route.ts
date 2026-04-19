import { createEvents } from 'ics';
import { supabase } from '@/lib/supabase';
import { NextResponse } from 'next/server';

export async function GET() {
  const { data: tasks } = await supabase.from('tasks').select('*');
  
  const events: any[] = tasks?.map(task => {
    const date = new Date(task.due_date);
    const [hours, minutes] = (task.due_time || "09:00").split(':').map(Number);
    
    return {
      start: [date.getFullYear(), date.getMonth() + 1, date.getDate(), hours, minutes],
      duration: { minutes: task.estimated_minutes || 30 },
      title: task.title,
      description: task.description,
      categories: [task.priority],
      // Եթե ամենօրյա է
      ...(task.frequency === 'daily' && { recurrenceRule: 'FREQ=DAILY' })
    };
  }) || [];

  const { error, value } = createEvents(events);
  
  return new Response(value, {
    headers: {
      'Content-Type': 'text/calendar',
      'Content-Disposition': 'attachment; filename="design-tasks.ics"',
    },
  });
}