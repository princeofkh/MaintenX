/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  BookOpen, 
  PlusCircle, 
  CheckCircle, 
  User, 
  Trophy, 
  Search, 
  Mic, 
  MicOff, 
  Send, 
  Clock, 
  Wrench, 
  ShieldCheck,
  TrendingUp,
  Bell,
  Settings,
  Calendar,
  MessageSquare,
  Users,
  LogOut,
  Loader2,
  X,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type } from "@google/genai";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer
} from 'recharts';

// --- Types ---

interface UserProfile {
  id: string;
  name: string;
  role: string;
  site: string;
  email: string;
  trust_score: number;
  total_submissions: number;
  validated_submissions: number;
  total_mttr_saved: number;
}

interface KnowledgeCard {
  id: string;
  title: string;
  equipment: string;
  site: string;
  failure_description: string;
  root_cause: string;
  solution_steps: string; // JSON string
  tags: string;
  mttr_minutes: number;
  parts_used: string;
  submitted_by: string;
  submission_date: string;
  validation_status: 'pending' | 'approved' | 'rejected';
  validated_by?: string;
  validation_date?: string;
  reuse_count: number;
}

// --- Gemini Service ---

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

const structureReport = async (rawText: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Structure this industrial maintenance report into a standardized knowledge card. 
    Raw Report: "${rawText}"`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: "Concise title of the failure and fix" },
          equipment: { type: Type.STRING, description: "The machine or system involved" },
          failure_description: { type: Type.STRING, description: "What exactly went wrong" },
          root_cause: { type: Type.STRING, description: "The underlying reason for the failure" },
          solution_steps: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "Step-by-step instructions to fix the issue"
          },
          tags: { type: Type.STRING, description: "Comma-separated keywords" },
          mttr_minutes: { type: Type.INTEGER, description: "Estimated time to repair in minutes" },
          parts_used: { type: Type.STRING, description: "List of replacement parts needed" }
        },
        required: ["title", "equipment", "failure_description", "root_cause", "solution_steps", "mttr_minutes"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};

// --- Mock Data for Chart ---
const chartData = [
  { name: 'Sun', schedule: 400, confirmed: 240, busy: 100 },
  { name: 'Mon', schedule: 300, confirmed: 139, busy: 200 },
  { name: 'Tue', schedule: 200, confirmed: 980, busy: 300 },
  { name: 'Wed', schedule: 278, confirmed: 390, busy: 150 },
  { name: 'Thu', schedule: 189, confirmed: 480, busy: 250 },
  { name: 'Fri', schedule: 239, confirmed: 380, busy: 180 },
  { name: 'Sat', schedule: 349, confirmed: 430, busy: 210 },
];

// --- Components ---

const SidebarIcon = ({ icon: Icon, active, onClick }: { icon: any, active?: boolean, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className={`p-3 rounded-xl transition-all duration-200 ${
      active ? 'bg-zinc-900 text-white shadow-lg' : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900'
    }`}
  >
    <Icon size={22} />
  </button>
);

const StatCard = ({ title, value, change, color }: { title: string, value: string | number, change: string, color: string }) => (
  <div className="bg-white p-5 rounded-2xl border border-zinc-100 shadow-sm flex-1">
    <div className="flex justify-between items-start mb-2">
      <p className="text-zinc-500 text-xs font-semibold flex items-center gap-1">
        <div className={`w-1.5 h-1.5 rounded-full ${color}`} />
        {title}
      </p>
    </div>
    <div className="flex items-baseline gap-2">
      <h4 className="text-2xl font-bold">{value}</h4>
      <span className="text-[10px] font-bold text-emerald-500">↑ {change}</span>
    </div>
  </div>
);

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cards, setCards] = useState<KnowledgeCard[]>([]);
  const [pendingCards, setPendingCards] = useState<KnowledgeCard[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [rawInput, setRawInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [structuredDraft, setStructuredDraft] = useState<any>(null);

  useEffect(() => {
    fetchUser();
    fetchCards();
    fetchStats();
    fetchPendingCards();
  }, []);

  const fetchUser = async () => {
    const res = await fetch('/api/users/u1');
    const data = await res.json();
    setUser(data);
  };

  const fetchCards = async () => {
    const res = await fetch('/api/cards?status=approved');
    const data = await res.json();
    setCards(data);
  };

  const fetchPendingCards = async () => {
    const res = await fetch('/api/cards?status=pending');
    const data = await res.json();
    setPendingCards(data);
  };

  const fetchStats = async () => {
    const res = await fetch('/api/stats');
    const data = await res.json();
    setStats(data);
  };

  const handleVoiceSubmit = async () => {
    if (!rawInput.trim()) return;
    setIsProcessing(true);
    try {
      const draft = await structureReport(rawInput);
      setStructuredDraft(draft);
    } catch (error) {
      console.error("Gemini error:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  const confirmSubmission = async () => {
    if (!structuredDraft || !user) return;
    const res = await fetch('/api/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...structuredDraft, site: user.site, submitted_by: user.id })
    });
    if (res.ok) {
      setStructuredDraft(null);
      setRawInput('');
      setActiveTab('dashboard');
      fetchCards();
      fetchStats();
      fetchPendingCards();
    }
  };

  const validateCard = async (id: string, status: 'approved' | 'rejected') => {
    if (!user) return;
    const res = await fetch(`/api/cards/${id}/validate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, validated_by: user.id })
    });
    if (res.ok) {
      fetchPendingCards();
      fetchCards();
      fetchStats();
    }
  };

  return (
    <div className="flex h-screen bg-[#F8F9FB] font-sans text-zinc-900 overflow-hidden">
      {/* Slim Sidebar */}
      <aside className="w-20 bg-white border-r border-zinc-100 flex flex-col items-center py-8 gap-8 shrink-0">
        <div className="w-10 h-10 bg-zinc-900 rounded-xl flex items-center justify-center text-white mb-4">
          <ShieldCheck size={24} />
        </div>
        
        <nav className="flex flex-col gap-4">
          <SidebarIcon icon={LayoutDashboard} active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
          <SidebarIcon icon={MessageSquare} active={activeTab === 'submit'} onClick={() => setActiveTab('submit')} />
          <SidebarIcon icon={Calendar} active={activeTab === 'validate'} onClick={() => setActiveTab('validate')} />
          <SidebarIcon icon={Users} active={activeTab === 'leaderboard'} onClick={() => setActiveTab('leaderboard')} />
          <SidebarIcon icon={BookOpen} active={activeTab === 'library'} onClick={() => setActiveTab('library')} />
          <SidebarIcon icon={Trophy} active={activeTab === 'analytics'} onClick={() => setActiveTab('analytics')} />
        </nav>

        <div className="mt-auto flex flex-col gap-4">
          <SidebarIcon icon={LogOut} onClick={() => {}} />
          <div className="w-10 h-10 rounded-full bg-zinc-100 border border-zinc-200 overflow-hidden cursor-pointer" onClick={() => setActiveTab('profile')}>
            <img src="https://picsum.photos/seed/user/100/100" alt="Profile" referrerPolicy="no-referrer" />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-20 px-8 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Good Morning, {user?.name.split(' ')[0] || 'Technician'}! 👋</h1>
            <p className="text-xs text-zinc-400 font-medium">Building strong reliability with every interaction.</p>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
              <input 
                type="text" 
                placeholder="Search..." 
                className="bg-white border border-zinc-100 rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/5 w-64 shadow-sm"
              />
            </div>
            <button className="p-2.5 bg-white border border-zinc-100 rounded-xl text-zinc-400 hover:text-zinc-900 shadow-sm">
              <Bell size={18} />
            </button>
            <button className="p-2.5 bg-white border border-zinc-100 rounded-xl text-zinc-400 hover:text-zinc-900 shadow-sm">
              <Settings size={18} />
            </button>
          </div>
        </header>

        {/* Dashboard Grid */}
        <div className="flex-1 overflow-y-auto px-8 pb-8">
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-12 gap-6"
              >
                {/* Left Column - Main Stats & Charts */}
                <div className="col-span-12 lg:col-span-8 space-y-6">
                  
                  {/* Activity Summary */}
                  <section>
                    <div className="flex justify-between items-center mb-4">
                      <h2 className="text-sm font-bold">Activity Summary</h2>
                      <select className="text-[10px] font-bold bg-white border border-zinc-100 rounded-lg px-2 py-1 outline-none">
                        <option>Monthly</option>
                        <option>Weekly</option>
                      </select>
                    </div>
                    <div className="flex gap-4">
                      <StatCard title="Knowledge Captured" value={stats?.totalCards || 0} change="24%" color="bg-blue-500" />
                      <StatCard title="MTTR Saved (Min)" value={stats?.totalMTTR || 0} change="24%" color="bg-emerald-500" />
                      <StatCard title="Estimated Savings" value={`$${Math.round((stats?.totalMTTR || 0) * 1.5)}`} change="24%" color="bg-amber-500" />
                    </div>
                  </section>

                  {/* Productivity Summary (Chart) */}
                  <section className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                      <div>
                        <h2 className="text-sm font-bold">Productivity Summary</h2>
                        <div className="flex gap-4 mt-2">
                          <div className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full bg-zinc-200" />
                            <span className="text-[10px] text-zinc-400 font-bold">Available hours</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full bg-emerald-400" />
                            <span className="text-[10px] text-zinc-400 font-bold">Schedule</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full bg-amber-400" />
                            <span className="text-[10px] text-zinc-400 font-bold">Confirmed</span>
                          </div>
                        </div>
                      </div>
                      <select className="text-[10px] font-bold bg-zinc-50 border border-zinc-100 rounded-lg px-2 py-1 outline-none">
                        <option>Weekly</option>
                      </select>
                    </div>
                    
                    <div className="h-[240px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F1F1" />
                          <XAxis 
                            dataKey="name" 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fontSize: 10, fill: '#A1A1A1', fontWeight: 600 }} 
                            dy={10}
                          />
                          <YAxis 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fontSize: 10, fill: '#A1A1A1', fontWeight: 600 }} 
                          />
                          <Tooltip 
                            cursor={{ fill: 'transparent' }}
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                          />
                          <Bar dataKey="schedule" stackId="a" fill="#E4E4E7" radius={[0, 0, 0, 0]} barSize={32} />
                          <Bar dataKey="confirmed" stackId="a" fill="#4ADE80" radius={[0, 0, 0, 0]} />
                          <Bar dataKey="busy" stackId="a" fill="#FBBF24" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  {/* Recent Knowledge Cards */}
                  <section className="bg-white rounded-3xl border border-zinc-100 shadow-sm overflow-hidden">
                    <div className="p-6 border-b border-zinc-50 flex justify-between items-center">
                      <h2 className="text-sm font-bold">Recent Knowledge Cards ({cards.length})</h2>
                      <button onClick={() => setActiveTab('library')} className="text-[10px] font-bold text-zinc-400 hover:text-zinc-900 flex items-center gap-1">
                        View All <ChevronRight size={12} />
                      </button>
                    </div>
                    <div className="divide-y divide-zinc-50">
                      {cards.slice(0, 4).map((card) => (
                        <div key={card.id} className="p-5 flex items-center justify-between hover:bg-zinc-50 transition-colors cursor-pointer group">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center overflow-hidden shrink-0">
                              <img src={`https://picsum.photos/seed/${card.id}/100/100`} alt="Avatar" referrerPolicy="no-referrer" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="text-sm font-bold">{card.title}</h4>
                                <span className="text-[10px] font-bold text-zinc-400 bg-zinc-100 px-1.5 py-0.5 rounded uppercase">{card.equipment}</span>
                              </div>
                              <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">{card.failure_description}</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[10px] font-bold text-zinc-400">1h ago</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Right Column - Schedule & Feed */}
                <div className="col-span-12 lg:col-span-4 space-y-6">
                  
                  {/* Today's Validations */}
                  <section className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                      <h2 className="text-sm font-bold">Today Validations</h2>
                      <button onClick={() => setActiveTab('validate')} className="text-[10px] font-bold text-zinc-400 hover:text-zinc-900 flex items-center gap-1">
                        View Calendar <ChevronRight size={12} />
                      </button>
                    </div>
                    <div className="space-y-4 relative">
                      <div className="absolute left-[3px] top-0 bottom-0 w-[1px] bg-zinc-100" />
                      
                      {pendingCards.length > 0 ? pendingCards.slice(0, 3).map((card, i) => (
                        <div key={card.id} className="pl-6 relative">
                          <div className="absolute left-0 top-1.5 w-2 h-2 rounded-full bg-emerald-400 border-2 border-white shadow-sm" />
                          <p className="text-[10px] font-bold text-zinc-400 mb-1">09:00 AM</p>
                          <div className={`p-3 rounded-xl text-xs font-bold ${
                            i % 2 === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            Review: {card.title}
                          </div>
                        </div>
                      )) : (
                        <div className="text-center py-8">
                          <p className="text-xs text-zinc-400 font-medium">No pending validations</p>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* To Do List */}
                  <section className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                    <h2 className="text-sm font-bold mb-6">To Do</h2>
                    <div className="space-y-4">
                      {[
                        { task: 'Calibrate Conveyor B', user: '@sarah', status: 'pending' },
                        { task: 'Update M12 Bolt Card', user: '@nasir', status: 'pending' },
                        { task: 'Review Site A MTTR', user: '@alex', status: 'completed' },
                      ].map((item, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            item.status === 'completed' ? 'bg-zinc-900 border-zinc-900' : 'border-zinc-200'
                          }`}>
                            {item.status === 'completed' && <CheckCircle size={10} className="text-white" />}
                          </div>
                          <div className="flex-1 flex justify-between items-center">
                            <span className={`text-xs font-medium ${item.status === 'completed' ? 'text-zinc-300 line-through' : 'text-zinc-600'}`}>
                              {item.task}
                            </span>
                            <span className="text-[10px] font-bold text-zinc-400">{item.user}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Activity Feed */}
                  <section className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                    <h2 className="text-sm font-bold mb-6">Activity Feed</h2>
                    <div className="space-y-5">
                      {[
                        { user: 'Guy Hawkins', action: 'Sent a report', time: '1 hour ago' },
                        { user: 'Stephen Josh', action: 'Validated card', time: '2 days ago' },
                        { user: 'Received a payment', action: 'form...', time: '1 week ago' },
                      ].map((item, i) => (
                        <div key={i} className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-zinc-100 overflow-hidden">
                              <img src={`https://picsum.photos/seed/feed${i}/100/100`} alt="User" referrerPolicy="no-referrer" />
                            </div>
                            <div>
                              <p className="text-xs font-bold">{item.user}</p>
                              <p className="text-[10px] text-zinc-400 font-medium">{item.action}</p>
                            </div>
                          </div>
                          <p className="text-[10px] font-bold text-zinc-400">{item.time} «</p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </motion.div>
            )}

            {activeTab === 'library' && (
              <motion.div 
                key="library"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-5xl mx-auto space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {cards.map((card) => (
                    <div key={card.id} className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm hover:shadow-md transition-all cursor-pointer group">
                      <div className="flex justify-between items-start mb-4">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 bg-zinc-100 px-2 py-1 rounded">
                          {card.equipment}
                        </span>
                        <div className="flex items-center gap-1 text-zinc-400">
                          <Clock size={12} />
                          <span className="text-xs">{card.mttr_minutes}m MTTR</span>
                        </div>
                      </div>
                      <h3 className="text-lg font-bold mb-2 group-hover:text-zinc-600 transition-colors">{card.title}</h3>
                      <p className="text-sm text-zinc-500 line-clamp-2 mb-4">{card.failure_description}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {activeTab === 'validate' && (
              <motion.div 
                key="validate"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-5xl mx-auto space-y-6"
              >
                <div className="grid grid-cols-1 gap-4">
                  {pendingCards.map((card) => (
                    <div key={card.id} className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 bg-zinc-100 px-2 py-1 rounded">
                            {card.equipment}
                          </span>
                          <h4 className="text-lg font-bold mt-2">{card.title}</h4>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => validateCard(card.id, 'rejected')} className="px-4 py-2 rounded-xl border border-zinc-200 text-sm font-bold hover:bg-red-50 hover:text-red-600 transition-all">Reject</button>
                          <button onClick={() => validateCard(card.id, 'approved')} className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-sm font-bold hover:bg-zinc-800 transition-all">Approve</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {activeTab === 'profile' && (
              <motion.div 
                key="profile"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-2xl mx-auto space-y-6"
              >
                <div className="bg-white rounded-3xl p-8 border border-zinc-100 shadow-sm text-center">
                  <div className="w-24 h-24 rounded-full bg-zinc-100 flex items-center justify-center mx-auto mb-4 overflow-hidden border-4 border-white shadow-lg">
                    <User size={48} className="text-zinc-300" />
                  </div>
                  <h3 className="text-2xl font-bold">{user?.name}</h3>
                  <p className="text-zinc-500 font-medium">{user?.role} • {user?.site}</p>
                </div>
                <div className="bg-zinc-900 rounded-3xl p-6 text-white">
                  <h4 className="font-bold mb-2">Demo Settings</h4>
                  <div className="flex gap-2">
                    <button onClick={() => setUser(u => u ? ({ ...u, role: 'Technician' }) : null)} className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${user?.role === 'Technician' ? 'bg-white text-zinc-900' : 'bg-zinc-800 text-zinc-400'}`}>Technician Mode</button>
                    <button onClick={() => setUser(u => u ? ({ ...u, role: 'Expert' }) : null)} className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${user?.role === 'Expert' ? 'bg-white text-zinc-900' : 'bg-zinc-800 text-zinc-400'}`}>Expert Mode</button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Submission Overlay */}
      <AnimatePresence>
        {activeTab === 'submit' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-zinc-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-8 border-b border-zinc-100 flex justify-between items-center shrink-0">
                <h2 className="text-xl font-bold">Capture Knowledge</h2>
                <button onClick={() => setActiveTab('dashboard')} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 space-y-6">
                {!structuredDraft ? (
                  <div className="space-y-6">
                    <div className="relative">
                      <textarea 
                        className="w-full min-h-[240px] bg-zinc-50 border border-zinc-100 rounded-2xl p-6 focus:outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all resize-none text-sm font-medium"
                        placeholder="Describe the failure..."
                        value={rawInput}
                        onChange={(e) => setRawInput(e.target.value)}
                      />
                      <button 
                        onClick={() => setIsRecording(!isRecording)}
                        className={`absolute bottom-4 right-4 w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-lg ${
                          isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-zinc-900 text-white'
                        }`}
                      >
                        {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
                      </button>
                    </div>
                    <button 
                      onClick={handleVoiceSubmit}
                      disabled={isProcessing || !rawInput.trim()}
                      className="w-full bg-zinc-900 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 transition-all disabled:opacity-50 shadow-xl"
                    >
                      {isProcessing ? <><Loader2 className="animate-spin" size={20} /> AI Structuring...</> : <><Send size={20} /> Generate Card</>}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="bg-zinc-50 rounded-2xl p-6 space-y-4 border border-zinc-100">
                      <h4 className="text-lg font-bold">{structuredDraft.title}</h4>
                      <p className="text-xs text-zinc-500 font-medium">{structuredDraft.failure_description}</p>
                    </div>
                    <div className="flex gap-3">
                      <button onClick={() => setStructuredDraft(null)} className="flex-1 border border-zinc-200 py-4 rounded-2xl font-bold hover:bg-zinc-50 transition-all text-sm">Edit</button>
                      <button onClick={confirmSubmission} className="flex-1 bg-zinc-900 text-white py-4 rounded-2xl font-bold hover:bg-zinc-800 transition-all text-sm shadow-xl">Confirm</button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
