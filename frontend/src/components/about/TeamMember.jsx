// src/components/about/TeamMember.jsx
import React from 'react';

const TeamMember = ({ member }) => {
  return (
    <div className="bg-[#121a16] rounded-xl overflow-hidden shadow-lg transition-transform duration-300 hover:scale-[1.02]">
      <div className="h-64 overflow-hidden relative bg-[#121a16]">
        <img width={640} height={360}
          loading="lazy"
          src={member.imageUrl}
          alt={member.name}
          className="w-full h-full object-cover transition-transform duration-500 hover:scale-110"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = '/assets/images/about/team1.webp';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b100e] to-transparent"></div>
      </div>
      <div className="p-5">
        <h3 className="text-xl font-bold text-white mb-1">{member.name}</h3>
        <span className="text-[#d6ff3f] text-sm block mb-3">{member.role}</span>
        <p className="text-sm text-gray-300">{member.bio}</p>

        <div className="mt-4 flex space-x-3">
          <a href="#" className="text-gray-400 hover:text-white transition-colors">
            <i className="fab fa-linkedin"></i>
          </a>
          <a href="#" className="text-gray-400 hover:text-white transition-colors">
            <i className="fab fa-twitter"></i>
          </a>
          <a href="#" className="text-gray-400 hover:text-white transition-colors">
            <i className="fas fa-envelope"></i>
          </a>
        </div>
      </div>
    </div>
  );
};

export default TeamMember;