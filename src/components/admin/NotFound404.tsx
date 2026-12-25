import React from 'react';
import notFoundImg from '../../assets/404 page.png';

interface NotFound404Props {
  onBackHome: () => void;
}

export const NotFound404: React.FC<NotFound404Props> = ({ onBackHome }) => {
  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center text-center px-4 py-8 space-y-6">
      <div className="max-w-2xl w-full rounded-3xl overflow-hidden border border-zinc-800 shadow-2xl bg-zinc-950">
        <img
          src={notFoundImg}
          alt="404 Page Not Found"
          className="w-full h-auto object-cover"
        />
      </div>

      <div className="space-y-1.5 max-w-md">
        <h2 className="text-2xl font-serif font-extrabold text-white">
          Lost in the Bermuda Triangle!
        </h2>
        <p className="text-xs text-zinc-400">
          This route doesn’t exist—head back to Rapid Lounge Voi for the drinks and music.
        </p>
      </div>

      <button
        type="button"
        onClick={onBackHome}
        className="bg-amber-500 hover:bg-amber-600 text-black font-extrabold px-7 py-3 rounded-xl text-xs transition shadow-lg shadow-amber-500/20"
      >
        ← Return to Rapid Lounge Voi
      </button>
    </div>
  );
};