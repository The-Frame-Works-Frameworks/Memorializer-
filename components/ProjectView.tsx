
import React, { useState } from 'react';
import type { Project, ConversationSnippet } from '../types';
import { ChevronDownIcon, FileTextIcon, TagsIcon, BookOpenIcon } from './Icons';

interface ProjectViewProps {
  projects: Project[];
}

const Conversation: React.FC<{ conversation: ConversationSnippet }> = ({ conversation }) => {
    const getCategoryStyles = (cat: string) => {
        switch (cat) {
            case 'prompt': return 'border-emerald-500 bg-emerald-900/20 text-emerald-100';
            case 'response': return 'border-blue-500 bg-blue-900/20 text-blue-100';
            case 'insight': return 'border-amber-500 bg-amber-900/20 text-amber-100';
            case 'code': return 'border-purple-500 bg-purple-900/20 font-mono text-purple-100';
            default: return 'border-slate-500 bg-slate-900/20 text-slate-100';
        }
    };

    const getCategoryLabel = (cat: string) => {
        switch (cat) {
            case 'prompt': return 'User Prompt';
            case 'response': return 'AI Response';
            case 'insight': return 'Key Insight';
            case 'code': return 'Code Block';
            default: return 'Data Point';
        }
    };

    return (
        <div className={`p-4 rounded-lg border transition-all hover:shadow-md ${getCategoryStyles(conversation.category)}`}>
            <div className="flex justify-between items-start mb-2">
                <p className="text-[10px] uppercase tracking-widest opacity-60 font-bold flex items-center gap-2">
                    <FileTextIcon className="w-3 h-3" />
                    {conversation.sourceFile}
                </p>
                <span className="text-[10px] uppercase tracking-widest font-black px-2 py-0.5 rounded bg-black/30">
                    {getCategoryLabel(conversation.category)}
                </span>
            </div>
            <div className="text-sm leading-relaxed">
                {conversation.category === 'code' ? (
                    <pre className="whitespace-pre-wrap overflow-x-auto">{conversation.snippet}</pre>
                ) : (
                    <p className="italic">"{conversation.snippet}"</p>
                )}
            </div>
        </div>
    );
}

const ProjectCard: React.FC<{ project: Project; index: number }> = ({ project, index }) => {
    const [isExpanded, setIsExpanded] = useState(index < 2); // Auto-expand first two projects

    return (
        <div className="bg-slate-800 border border-slate-700 rounded-xl shadow-lg overflow-hidden transition-all duration-300 ease-in-out">
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex justify-between items-center p-4 sm:p-6 text-left bg-slate-800 hover:bg-slate-700/50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
                <h3 className="text-2xl sm:text-3xl font-display font-bold text-indigo-400 tracking-tight">{project.title}</h3>
                <ChevronDownIcon className={`w-6 h-6 text-slate-400 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
            </button>
            {isExpanded && (
                 <div className="p-4 sm:p-6 border-t border-slate-700/50 animate-fade-in">
                    <div className="mb-8">
                        <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-500 mb-3 flex items-center gap-2">
                            <BookOpenIcon className="w-3 h-3" /> Abstract
                        </h4>
                        <p className="text-slate-300 leading-relaxed font-medium">{project.summary}</p>
                    </div>

                    <div className="mb-8">
                        <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-500 mb-3 flex items-center gap-2">
                            <TagsIcon className="w-3 h-3" /> Taxonomy
                        </h4>
                        <div className="flex flex-wrap gap-2">
                            {project.themes.map(theme => (
                                <span key={theme} className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] uppercase tracking-wider font-bold rounded">
                                    {theme}
                                </span>
                            ))}
                        </div>
                    </div>
                    
                    <div>
                         <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-500 mb-4">Extracted Neural Data</h4>
                         <div className="space-y-4">
                            {project.conversations.map((conv, idx) => (
                                <Conversation key={idx} conversation={conv} />
                            ))}
                         </div>
                    </div>
                 </div>
            )}
        </div>
    );
};


export const ProjectView: React.FC<ProjectViewProps> = ({ projects }) => {
  return (
    <div className="w-full">
      <h2 className="text-3xl font-extrabold text-center mb-8 text-slate-100">Assembled Projects</h2>
      <div className="space-y-6">
        {projects.map((project, index) => (
          <ProjectCard key={index} project={project} index={index} />
        ))}
      </div>
    </div>
  );
};
