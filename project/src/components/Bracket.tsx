{/* SVG Bracket Tree with fixed structural layout */}
      <div className="w-full bg-slate-50 rounded-xl p-3 sm:p-5 shadow-inner border border-gray-300 text-slate-900 mb-6 print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        <div className="w-full overflow-x-auto pb-4 touch-pan-x">
          <div className="w-[1060px] min-w-[1060px]">
            <svg className="cfp-print-svg w-full h-auto block" viewBox="0 0 1160 930" preserveAspectRatio="xMidYMid meet">
            {/* Column Headers */}
            {['FIRST ROUND (CAMPUS)', 'QUARTERFINALS', 'SEMIFINALS', 'CHAMPIONSHIP'].map((title, idx) => (
              <g key={idx}>
                <rect x={colX[idx]} y={16} width={slotW} height={32} rx={16} fill="#ffffff" stroke="#f59e0b" strokeWidth="2" />
                <text x={colX[idx] + slotW / 2} y={33} textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900" letterSpacing="0.3" alignmentBaseline="middle">{title}</text>
              </g>
            ))}

            {/* Bracket Tree */}
            <g transform="translate(0, 60)">
              {/* TOP HALF: Matchup 1 (#8 vs #9 -> Winner plays #1) */}
              <SvgTeamSlot x={colX[0]} y={110} team={s8} gameId={r1g1?.id} isSelected={winnerR1G1?.rank === 8 || winnerR1G1?.seed === 8} />
              <SvgTeamSlot x={colX[0]} y={190} team={s9} gameId={r1g1?.id} isSelected={winnerR1G1?.rank === 9 || winnerR1G1?.seed === 9} />
              {renderConnector(colX[0], 110, 190, colX[1])}

              <SvgTeamSlot x={colX[1]} y={70} team={s1} gameId={r2g1?.id} isSelected={winnerR2G1?.rank === 1 || winnerR2G1?.seed === 1} label="BYE" />
              <SvgTeamSlot x={colX[1]} y={150} team={winnerR1G1} gameId={r2g1?.id} isSelected={winnerR2G1?.id === winnerR1G1?.id && !!winnerR1G1} />
              {renderConnector(colX[1], 70, 150, colX[2])}

              {/* TOP HALF: Matchup 2 (#5 vs #12 -> Winner plays #4) */}
              <SvgTeamSlot x={colX[0]} y={310} team={s5} gameId={r1g2?.id} isSelected={winnerR1G2?.rank === 5 || winnerR1G2?.seed === 5} />
              <SvgTeamSlot x={colX[0]} y={390} team={s12} gameId={r1g2?.id} isSelected={winnerR1G2?.rank === 12 || winnerR1G2?.seed === 12} />
              {renderConnector(colX[0], 310, 390, colX[1])}

              <SvgTeamSlot x={colX[1]} y={270} team={s4} gameId={r2g2?.id} isSelected={winnerR2G2?.rank === 4 || winnerR2G2?.seed === 4} label="BYE" />
              <SvgTeamSlot x={colX[1]} y={350} team={winnerR1G2} gameId={r2g2?.id} isSelected={winnerR2G2?.id === winnerR1G2?.id && !!winnerR1G2} />
              {renderConnector(colX[1], 270, 350, colX[2])}

              {/* SEMIFINAL 1 */}
              <SvgTeamSlot x={colX[2]} y={110} team={winnerR2G1} gameId={r3g1?.id} isSelected={winnerR3G1?.id === winnerR2G1?.id && !!winnerR2G1} />
              <SvgTeamSlot x={colX[2]} y={310} team={winnerR2G2} gameId={r3g1?.id} isSelected={winnerR3G1?.id === winnerR2G2?.id && !!winnerR2G2} />
              {renderConnector(colX[2], 110, 310, colX[3])}

              {/* BOTTOM HALF: Matchup 3 (#6 vs #11 -> Winner plays #3) */}
              <SvgTeamSlot x={colX[0]} y={550} team={s6} gameId={r1g3?.id} isSelected={winnerR1G3?.rank === 6 || winnerR1G3?.seed === 6} />
              <SvgTeamSlot x={colX[0]} y={630} team={s11} gameId={r1g3?.id} isSelected={winnerR1G3?.rank === 11 || winnerR1G3?.seed === 11} />
              {renderConnector(colX[0], 550, 630, colX[1])}

              <SvgTeamSlot x={colX[1]} y={510} team={s3} gameId={r2g3?.id} isSelected={winnerR2G3?.rank === 3 || winnerR2G3?.seed === 3} label="BYE" />
              <SvgTeamSlot x={colX[1]} y={590} team={winnerR1G3} gameId={r2g3?.id} isSelected={winnerR2G3?.id === winnerR1G3?.id && !!winnerR1G3} />
              {renderConnector(colX[1], 510, 590, colX[2])}

              {/* BOTTOM HALF: Matchup 4 (#7 vs #10 -> Winner plays #2) */}
              <SvgTeamSlot x={colX[0]} y={750} team={s7} gameId={r1g4?.id} isSelected={winnerR1G4?.rank === 7 || winnerR1G4?.seed === 7} />
              <SvgTeamSlot x={colX[0]} y={830} team={s10} gameId={r1g4?.id} isSelected={winnerR1G4?.rank === 10 || winnerR1G4?.seed === 10} />
              {renderConnector(colX[0], 750, 830, colX[1])}

              <SvgTeamSlot x={colX[1]} y={710} team={s2} gameId={r2g4?.id} isSelected={winnerR2G4?.rank === 2 || winnerR2G4?.seed === 2} label="BYE" />
              <SvgTeamSlot x={colX[1]} y={790} team={winnerR1G4} gameId={r2g4?.id} isSelected={winnerR2G4?.id === winnerR1G4?.id && !!winnerR1G4} />
              {renderConnector(colX[1], 710, 790, colX[2])}

              {/* SEMIFINAL 2 */}
              <SvgTeamSlot x={colX[2]} y={550} team={winnerR2G3} gameId={r3g2?.id} isSelected={winnerR3G2?.id === winnerR2G3?.id && !!winnerR2G3} />
              <SvgTeamSlot x={colX[2]} y={750} team={winnerR2G4} gameId={r3g2?.id} isSelected={winnerR3G2?.id === winnerR2G4?.id && !!winnerR2G4} />
              {renderConnector(colX[2], 550, 750, colX[3])}

              {/* NATIONAL CHAMPIONSHIP GAME */}
              <SvgTeamSlot x={colX[3]} y={210} team={winnerR3G1} gameId={r4g1?.id} isSelected={champion?.id === winnerR3G1?.id && !!winnerR3G1} />
              <SvgTeamSlot x={colX[3]} y={650} team={winnerR3G2} gameId={r4g1?.id} isSelected={champion?.id === winnerR3G2?.id && !!winnerR3G2} />
              {renderConnector(colX[3], 210, 650, champX)}

              {/* CENTER BRANDING */}
              <text x={colX[3] + slotW / 2} y={425} textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900" letterSpacing="1">COLLEGE FOOTBALL</text>
              <text x={colX[3] + slotW / 2} y={445} textAnchor="middle" fill="#d97706" fontSize="16" fontWeight="900" letterSpacing="1">PLAYOFF FINAL</text>

              {/* NATIONAL CHAMPION PODIUM */}
              <text x={champX + slotW / 2} y={395} textAnchor="middle" fill="#d97706" fontSize="13" fontWeight="900" letterSpacing="0.8">🏆 NATIONAL CHAMPION</text>
              <foreignObject x={champX} y={408} width={slotW} height={44}>
                {champion ? (
                  <div className="w-full h-full flex items-stretch overflow-hidden rounded-lg border-2 border-amber-400 shadow-lg">
                    <span className="w-8 flex-shrink-0 bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center">
                      {champion.rank || champion.seed}
                    </span>
                    <span
                      className="w-10 flex-shrink-0 flex items-center justify-center p-1"
                      style={{ backgroundColor: champMeta?.color || '#334155' }}
                    >
                      {champMeta ? (
                        <img
                          src={champMeta.darkLogo}
                          alt={champion.name}
                          onError={(e) => {
                            if (e.currentTarget.src !== champMeta.defaultLogo) {
                              e.currentTarget.src = champMeta.defaultLogo;
                            }
                          }}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs font-black text-white">
                          {champion.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </span>
                    <span className="flex-1 bg-slate-950 text-amber-300 flex items-center px-2.5 text-xs font-black uppercase tracking-tight truncate">
                      <span className="truncate">{champion.name}</span>
                    </span>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 text-xs font-bold text-amber-700 italic select-none">
                    Pick Champion
                  </div>
                )}
              </foreignObject>
            </g>
          </svg>
          </div>
        </div>
      </div>
