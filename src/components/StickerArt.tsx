import React, { useId } from 'react';
import { STICKERS } from '../data/poems';
import { artworkUrl } from '../utils/assetUrls';
import type { StickerId } from '../types';

interface StickerArtProps {
  stickerId: StickerId;
  size?: number;
  locked?: boolean;
  className?: string;
}

export const StickerArt: React.FC<StickerArtProps> = ({
  stickerId,
  size = 96,
  locked = false,
  className = '',
}) => {
  const stampClip = useId();
  const picture = STICKERS[stickerId]?.artwork;
  const filterStyle = locked
    ? { filter: 'brightness(0.25) saturate(0) opacity(0.28)' }
    : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={className}
      style={filterStyle}
      aria-hidden="true"
    >
      {/* Sticker white paper border */}
      <circle cx="60" cy="60" r="54" fill="#FFFDF7" stroke="#E8D8B8" strokeWidth="4" />
      {picture && (
        <g>
          <defs><clipPath id={stampClip}><circle cx="60" cy="60" r="45" /></clipPath></defs>
          <image href={artworkUrl(picture)} x="15" y="15" width="90" height="90"
            preserveAspectRatio="xMidYMid slice" clipPath={`url(#${stampClip})`} />
          <circle cx="60" cy="60" r="46" fill="none" stroke="#93543c" strokeWidth="3" />
          <circle cx="60" cy="60" r="50" fill="none" stroke="#b78d63" strokeWidth="1" />
        </g>
      )}
      {stickerId === 'goose' && (
        <g transform="translate(60,64)">
          <ellipse cx="4" cy="12" rx="30" ry="20" fill="#FFFDF9" stroke="#D8CEBA" strokeWidth="2.5" />
          <path
            d="M-16 4 Q-24 -24 -12 -34 Q-3 -40 4 -31 Q8 -24 0 -10 Q-2 2 -2 8"
            fill="#FFFDF9"
            stroke="#D8CEBA"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="-8" cy="-30" r="10" fill="#FFFDF9" />
          <path d="M-16 -30 Q-28 -29 -26 -23 Q-24 -19 -15 -23 Z" fill="#F08B49" />
          <circle cx="-11" cy="-32" r="2.2" fill="#3D342C" />
          <circle cx="-5" cy="-27" r="3" fill="#F29398" opacity="0.7" />
          <path d="M-2 10 Q16 4 26 12 Q16 22 0 18 Z" fill="#F5ECD8" />
          <path d="M-4 30 L-10 38 M12 30 L8 38" stroke="#E56B55" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
      {stickerId === 'lotus_flower' && (
        <g transform="translate(60,66)">
          <ellipse cx="0" cy="20" rx="34" ry="11" fill="#5E9A78" />
          <path d="M-24 14 Q-34 -8 -12 -18 Q-6 2 -4 14 Z" fill="#F8C6CA" />
          <path d="M24 14 Q34 -8 12 -18 Q6 2 4 14 Z" fill="#F8C6CA" />
          <path d="M-15 14 Q-22 -18 0 -30 Q22 -18 15 14 Z" fill="#F29398" />
          <path d="M0 -34 Q-12 -12 -6 14 L6 14 Q12 -12 0 -34 Z" fill="#F6ABB0" />
          <circle cx="0" cy="-4" r="5" fill="#F5CE5B" />
        </g>
      )}
      {stickerId === 'red_carp' && (
        <g transform="translate(60,60)">
          <path d="M24 0 Q42 -18 44 -4 Q36 2 44 10 Q38 22 22 4 Z" fill="#F29398" />
          <ellipse cx="-2" cy="0" rx="28" ry="18" fill="#E56B55" />
          <path d="M-28 0 Q-16 -14 8 -14 Q16 -2 12 8 Q-8 14 -28 0 Z" fill="#F28A73" />
          <circle cx="-16" cy="-4" r="4" fill="#FFFDF9" />
          <circle cx="-17" cy="-4" r="2.2" fill="#3D342C" />
          <circle cx="-34" cy="-12" r="3" fill="#74C0BC" opacity="0.7" />
          <circle cx="-40" cy="-22" r="4.5" fill="#74C0BC" opacity="0.6" />
        </g>
      )}
      {stickerId === 'lotus_leaf' && (
        <g transform="translate(60,62)">
          <path d="M0 10 L0 32" stroke="#4D8565" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="0" cy="0" rx="36" ry="24" fill="#5E9A78" />
          <path d="M0 0 L28 -10 L34 2 Z" fill="#FFFDF7" />
          <path d="M0 0 L-22 -14 M0 0 L-26 6 M0 0 L-6 20 M0 0 L18 14" stroke="#88C19F" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="-12" cy="-5" r="5.5" fill="#BEEAE6" />
          <circle cx="-14" cy="-7" r="2" fill="#FFFFFF" />
        </g>
      )}
      {stickerId === 'oriole' && (
        <g transform="translate(60,64)">
          <path d="M-34 22 Q0 16 34 22" stroke="#8C6B4F" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="0" cy="4" rx="22" ry="18" fill="#F5CE5B" />
          <circle cx="-8" cy="-12" r="14" fill="#F5CE5B" />
          <path d="M4 -2 Q22 -8 24 8 Q12 16 0 10 Z" fill="#E8B43C" />
          <path d="M-21 -12 L-31 -8 L-20 -5 Z" fill="#E56B55" />
          <circle cx="-12" cy="-14" r="2.6" fill="#3D342C" />
          <circle cx="-6" cy="-9" r="3.4" fill="#F29398" opacity="0.65" />
          <path d="M22 -24 Q28 -30 28 -18" stroke="#E56B55" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <circle cx="20" cy="-16" r="3.5" fill="#E56B55" />
        </g>
      )}
      {stickerId === 'peach_blossom' && (
        <g transform="translate(60,62)">
          <path d="M-32 24 Q-4 8 28 -18" stroke="#8C6B4F" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <g transform="translate(-8,6)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-11"
                rx="7"
                ry="10"
                fill="#F7B2B7"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx="0" cy="0" r="5" fill="#F5CE5B" />
          </g>
          <g transform="translate(18,-10) scale(0.8)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="0"
                cy="-11"
                rx="7"
                ry="10"
                fill="#F29398"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx="0" cy="0" r="5" fill="#F5CE5B" />
          </g>
        </g>
      )}
      {stickerId === 'moonlight' && (
        <g>
          <circle cx="60" cy="57" r="39" fill="#354F63" />
          <circle cx="67" cy="47" r="19" fill="#F6D485" />
          <circle cx="73" cy="43" r="4" fill="#E8BE70" opacity=".55" />
          <path d="M23 71 Q36 64 46 70 T67 70 M43 77 Q53 73 68 77 T91 75" fill="none" stroke="#CAD8CF" strokeWidth="3" strokeLinecap="round" />
          <path d="M28 85 Q44 79 55 84 T89 83" fill="none" stroke="#F3DFAB" strokeWidth="2"/>
          <circle cx="40" cy="42" r="2" fill="#EFE2AF" />
        </g>
      )}
      {stickerId === 'hometown_window' && (
        <g strokeLinejoin="round">
          <path d="M31 30 H89 V91 H31Z" fill="#96A59A" stroke="#815E44" strokeWidth="4" />
          <circle cx="66" cy="45" r="8" fill="#FFE3A2" />
          <path d="M34 81 L51 63 L60 69 L74 54 L86 70 V87 H34Z" fill="#648078" />
          <path d="M47 83 V72 L57 64 L69 73 V83Z" fill="#F4DAB5" />
          <path d="M43 73 L57 62 L71 73" fill="none" stroke="#655B4B" strokeWidth="3" />
          <path d="M30 30 L41 38 V84 L30 91Z M90 30 L79 38 V84 L90 91Z" fill="#BB8965" stroke="#79553F" strokeWidth="3" />
          <path d="M32 52 L39 55 M32 68 L39 69 M81 55 L88 52 M81 69 L88 68" stroke="#79553F" strokeWidth="2" />
          <path d="M26 92 H94" stroke="#79553F" strokeWidth="5" strokeLinecap="round" />
        </g>
      )}
      {stickerId === 'dragonfly' && (
        <g transform="rotate(25 60 60)" strokeLinejoin="round">
          <path d="M60 53 Q31 23 21 34 Q18 46 55 57 M62 53 Q88 22 99 33 Q103 45 65 57" fill="#B9DCCA" stroke="#68968E" strokeWidth="2" />
          <path d="M57 59 Q32 47 27 62 Q30 72 57 62 M65 59 Q88 46 93 61 Q91 72 65 62" fill="#D5E9D7" stroke="#81A59A" strokeWidth="2" />
          <path d="M60 54 L61 88" stroke="#A45C43" strokeWidth="5" strokeLinecap="round" />
          <path d="M60 64 L62 64 M60 72 L62 72 M60 80 L62 80" stroke="#E7AE65" strokeWidth="2" />
          <ellipse cx="60" cy="51" rx="5" ry="8" fill="#C97650" />
          <circle cx="56" cy="44" r="5" fill="#50675D" /><circle cx="64" cy="44" r="5" fill="#50675D" />
        </g>
      )}
      {stickerId === 'lotus_bud' && (
        <g strokeLinejoin="round">
          <path d="M54 93 Q59 77 59 57 M56 91 Q69 78 80 76" fill="none" stroke="#567D60" strokeWidth="4" strokeLinecap="round" />
          <path d="M59 69 C39 62 48 43 59 29 C65 43 77 53 65 65Z" fill="#D68B8F" stroke="#AD717A" strokeWidth="2" />
          <path d="M58 67 Q49 48 59 29 Q59 38 63 48 T58 67Z" fill="#EAB5AC" />
          <path d="M46 59 Q57 63 59 69 Q62 62 72 56 Q69 71 58 72Z" fill="#728B63" />
          <ellipse cx="80" cy="75" rx="17" ry="8" fill="#86AC86" transform="rotate(-14 80 75)" />
          <path d="M69 78 L86 73" stroke="#648D70" strokeWidth="1.5" />
        </g>
      )}
      {stickerId === 'sunset' && (
        <g>
          <circle cx="63" cy="47" r="22" fill="#D77C50" />
          <path d="M21 75 Q33 69 47 50 Q56 49 62 64 Q74 61 82 52 Q91 58 98 70 V79 H22Z" fill="#92A59B" />
          <path d="M23 83 Q43 78 61 62 Q69 61 77 72 Q88 66 97 72 Q93 82 86 87H31Z" fill="#587F78" />
          <path d="M37 90 Q53 83 64 88 M62 93 L78 90" fill="none" stroke="#D2AC74" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {stickerId === 'stork_tower' && (
        <g strokeLinejoin="round">
          <path d="M34 91 H87 L83 85 H38Z" fill="#819890" />
          <path d="M42 67 H78 V85 H42Z M49 46 H71 V62 H49Z" fill="#E4BE87" stroke="#98734E" strokeWidth="2" />
          <path d="M48 69 V85 M59 69 V85 M71 69 V85 M53 48 V58 M66 48 V58" stroke="#AA694A" strokeWidth="3" />
          <path d="M28 60 Q44 63 60 49 Q78 62 92 59 L80 69 H40Z M39 42 Q49 43 60 32 Q71 43 81 42 L72 49 H48Z" fill="#537570" stroke="#425D56" strokeWidth="2" />
          <path d="M60 32 V28 M32 83 H88" stroke="#7A6349" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {stickerId === 'willow_tree' && (
        <g fill="none" strokeLinecap="round">
          <path d="M39 90 Q52 73 46 56 Q45 42 59 34 M46 63 Q52 48 77 43" stroke="#806B4E" strokeWidth="7" />
          <path d="M42 86 Q37 91 30 92 M44 87 L52 92" stroke="#806B4E" strokeWidth="4" />
          <path d="M55 38 Q38 32 32 65 M61 34 Q49 29 45 66 M58 37 Q63 33 62 68 M73 43 Q82 44 77 73 M77 43 Q89 47 88 63" stroke="#77906D" strokeWidth="2.2" />
          <g fill="#78A67F" strokeWidth="0">
            <path d="M40 42 Q31 44 32 52 Q39 49 40 42 M35 53 Q27 56 29 64 Q35 61 35 53 M50 43 Q44 44 42 52 Q49 50 50 43 M45 55 Q48 59 43 68 Q39 62 45 55 M61 44 Q70 50 65 55 Q60 52 61 44 M62 57 Q56 61 60 70 Q65 66 62 57 M78 52 Q72 56 74 63 Q80 59 78 52 M77 63 Q81 70 75 77 Q72 70 77 63 M87 55 Q93 57 90 65 Q86 63 87 55Z" />
          </g>
        </g>
      )}
      {stickerId === 'spring_scissors' && (
        <g transform="rotate(-18 60 60)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M50 73 Q70 52 86 33 Q84 51 57 76 M63 71 Q46 47 39 29 Q54 37 69 68" fill="#A6B9AE" stroke="#637E73" strokeWidth="2.5" />
          <ellipse cx="45" cy="79" rx="10" ry="12" fill="none" stroke="#B86A4F" strokeWidth="5" transform="rotate(33 45 79)" />
          <ellipse cx="70" cy="79" rx="9" ry="12" fill="none" stroke="#B86A4F" strokeWidth="5" transform="rotate(-27 70 79)" />
          <circle cx="60" cy="61" r="3.5" fill="#C09B58" />
          <path d="M76 22 Q83 13 94 20 Q86 29 76 22" fill="#93AB78" />
        </g>
      )}
    </svg>
  );
};
