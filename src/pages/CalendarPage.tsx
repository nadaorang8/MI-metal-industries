import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Modal, Input, Select, TextArea, Badge, EmptyState, Spinner } from '../components/ui';
import { todayISO, logActivity } from '../lib/utils';
import { Calendar as CalendarIcon, Plus, ChevronRight, ChevronLeft, Trash2, Edit2 } from 'lucide-react';

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  event_type: string;
  status: string;
  created_by: string | null;
}

const eventTypeLabels: Record<string, string> = {
  meeting: 'اجتماع',
  deadline: 'موعد نهائي',
  delivery: 'تسليم',
  production: 'إنتاج',
  maintenance: 'صيانة',
  other: 'أخرى',
};

const eventTypeColors: Record<string, string> = {
  meeting: 'bg-blue-100 text-blue-700 border-blue-200',
  deadline: 'bg-red-100 text-red-700 border-red-200',
  delivery: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  production: 'bg-amber-100 text-amber-700 border-amber-200',
  maintenance: 'bg-purple-100 text-purple-700 border-purple-200',
  other: 'bg-slate-100 text-slate-700 border-slate-200',
};

const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarPage() {
  const { user, canEdit } = useAuth();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editEvent, setEditEvent] = useState<CalendarEvent | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    event_date: todayISO(),
    event_type: 'meeting',
  });

  const loadEvents = useCallback(async () => {
    const { data, error } = await supabase
      .from('calendar_events')
      .select('*')
      .order('event_date', { ascending: true });

    if (!error && data) {
      setEvents(data as CalendarEvent[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => {
    setCurrentDate(new Date());
    setSelectedDate(todayISO());
  };

  const getEventsForDate = (dateStr: string): CalendarEvent[] => {
    return events.filter((e) => e.event_date === dateStr);
  };

  const openAdd = (dateStr?: string) => {
    setEditEvent(null);
    setForm({
      title: '',
      description: '',
      event_date: dateStr || selectedDate || todayISO(),
      event_type: 'meeting',
    });
    setShowModal(true);
  };

  const openEdit = (event: CalendarEvent) => {
    setEditEvent(event);
    setForm({
      title: event.title,
      description: event.description || '',
      event_date: event.event_date,
      event_type: event.event_type,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.title) return;

    if (editEvent) {
      const { error } = await supabase
        .from('calendar_events')
        .update({
          title: form.title,
          description: form.description || null,
          event_date: form.event_date,
          event_type: form.event_type,
        })
        .eq('id', editEvent.id);
      if (error) { alert('خطأ: ' + error.message); return; }
    } else {
      const { error } = await supabase.from('calendar_events').insert({
        title: form.title,
        description: form.description || null,
        event_date: form.event_date,
        event_type: form.event_type,
        status: 'pending',
        created_by: user?.id,
      });
      if (error) { alert('خطأ: ' + error.message); return; }
    }

    await logActivity(user?.id || null, user?.full_name || null, `${editEvent ? 'تعديل' : 'إضافة'} حدث: ${form.title}`, 'calendar');
    setShowModal(false);
    setForm({ title: '', description: '', event_date: todayISO(), event_type: 'meeting' });
    loadEvents();
  };

  const handleDelete = async (event: CalendarEvent) => {
    if (!confirm(`حذف الحدث "${event.title}"؟`)) return;
    await supabase.from('calendar_events').delete().eq('id', event.id);
    loadEvents();
  };

  const selectedDateEvents = selectedDate ? getEventsForDate(selectedDate) : [];

  if (loading) return <Spinner />;

  // Build calendar grid
  const calendarDays: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) calendarDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarDays.push(d);

  return (
    <div dir="rtl">
      <PageHeader
        title="التقويم"
        subtitle="إدارة المواعيد والأحداث"
        actions={
          canEdit && (
            <Button onClick={() => openAdd()}>
              <Plus className="w-4 h-4" />
              حدث جديد
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <Card className="p-5 lg:col-span-2">
          {/* Month navigation */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <button onClick={prevMonth} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
                <ChevronRight className="w-5 h-5 text-slate-600" />
              </button>
              <h2 className="text-lg font-bold text-slate-800 font-heading min-w-48 text-center">
                {monthNames[month]} {year}
              </h2>
              <button onClick={nextMonth} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
                <ChevronLeft className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <Button variant="secondary" size="sm" onClick={goToday}>
              اليوم
            </Button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {dayNames.map((day) => (
              <div key={day} className="text-center text-xs font-semibold text-slate-500 py-2">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((day, i) => {
              if (day === null) return <div key={i} className="aspect-square" />;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = getEventsForDate(dateStr);
              const isToday = dateStr === todayISO();
              const isSelected = dateStr === selectedDate;
              const hasEvents = dayEvents.length > 0;

              return (
                <button
                  key={i}
                  onClick={() => setSelectedDate(dateStr)}
                  className={`aspect-square rounded-lg p-1.5 flex flex-col items-center justify-start transition-all border-2 ${
                    isSelected
                      ? 'border-amber-500 bg-amber-50'
                      : isToday
                      ? 'border-amber-300 bg-amber-50/50'
                      : 'border-transparent hover:bg-slate-50'
                  }`}
                >
                  <span className={`text-sm font-num ${isToday ? 'text-amber-700 font-bold' : 'text-slate-700'}`}>
                    {day}
                  </span>
                  {hasEvents && (
                    <div className="flex flex-wrap gap-0.5 justify-center mt-0.5">
                      {dayEvents.slice(0, 3).map((e) => (
                        <div
                          key={e.id}
                          className={`w-1.5 h-1.5 rounded-full ${
                            e.event_type === 'deadline' ? 'bg-red-500' :
                            e.event_type === 'delivery' ? 'bg-emerald-500' :
                            e.event_type === 'production' ? 'bg-amber-500' :
                            e.event_type === 'meeting' ? 'bg-blue-500' :
                            e.event_type === 'maintenance' ? 'bg-purple-500' :
                            'bg-slate-400'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-slate-100">
            {Object.entries(eventTypeLabels).map(([key, label]) => (
              <div key={key} className="flex items-center gap-1.5">
                <div className={`w-3 h-3 rounded-full ${
                  key === 'deadline' ? 'bg-red-500' :
                  key === 'delivery' ? 'bg-emerald-500' :
                  key === 'production' ? 'bg-amber-500' :
                  key === 'meeting' ? 'bg-blue-500' :
                  key === 'maintenance' ? 'bg-purple-500' :
                  'bg-slate-400'
                }`} />
                <span className="text-xs text-slate-500">{label}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Selected date events */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-800 font-heading">
              {selectedDate ? new Date(selectedDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : 'اختر يوماً'}
            </h3>
            {canEdit && selectedDate && (
              <Button size="sm" variant="ghost" onClick={() => openAdd(selectedDate)}>
                <Plus className="w-4 h-4" />
              </Button>
            )}
          </div>

          {!selectedDate ? (
            <EmptyState icon={CalendarIcon} title="اختر يوماً" subtitle="اختر يوماً لعرض أو إضافة الأحداث" />
          ) : selectedDateEvents.length === 0 ? (
            <EmptyState icon={CalendarIcon} title="لا توجد أحداث" subtitle="لا توجد أحداث في هذا اليوم" />
          ) : (
            <div className="space-y-3">
              {selectedDateEvents.map((event) => (
                <div
                  key={event.id}
                  className={`p-3 rounded-xl border ${eventTypeColors[event.event_type] || eventTypeColors.other}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800">{event.title}</p>
                      {event.description && (
                        <p className="text-xs text-slate-600 mt-1">{event.description}</p>
                      )}
                      <Badge variant="default" >
                        {eventTypeLabels[event.event_type] || event.event_type}
                      </Badge>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEdit(event)}
                          className="p-1 text-slate-400 hover:text-amber-600 rounded"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(event)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Add/Edit Modal */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title={editEvent ? 'تعديل حدث' : 'حدث جديد'}>
        <div className="space-y-4">
          <Input label="العنوان" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="التاريخ" type="date" value={form.event_date} onChange={(v) => setForm({ ...form, event_date: v })} required />
            <Select
              label="النوع"
              value={form.event_type}
              onChange={(v) => setForm({ ...form, event_type: v })}
              options={Object.entries(eventTypeLabels).map(([v, l]) => ({ value: v, label: l }))}
            />
          </div>
          <TextArea label="الوصف" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editEvent ? 'حفظ' : 'إضافة'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
