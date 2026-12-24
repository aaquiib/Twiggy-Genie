export type MoodId = "chatpata" | "tired" | "rain" | "happy";

interface Mood {
  id: MoodId;
  /** What the girl calls it, and what a user of any gender would. */
  girlLabel: string;
  label: string;
  hint: string;
  /** The message a tap on the home page sends. It names dishes, because no city has them all. */
  request: string;
}

export const MOODS: Mood[] = [
  {
    id: "chatpata",
    girlLabel: "Chatpata",
    label: "Chatpata",
    hint: "Teekha, khatta, mazedaar",
    request: "Kuch chatpata khane ka mann hai, Pani Puri ya Chaat dikhao",
  },
  {
    id: "tired",
    girlLabel: "Thaki hui",
    label: "Thakan",
    hint: "Ghar jaisa aaram",
    request: "Aaj bahut thakan hai, Dal Makhani ya Khichdi jaisa ghar ka khana dikhao",
  },
  {
    id: "rain",
    girlLabel: "Baarish",
    label: "Baarish",
    hint: "Garma garam",
    request: "Baarish ho rahi hai, garma garam Pav Bhaji ya Masala Dosa dikhao",
  },
  {
    id: "happy",
    girlLabel: "Khushi",
    label: "Khushi",
    hint: "Kuch meetha ho jaye",
    request: "Aaj khushi ka din hai, kuch meetha ya phir biryani dikhao",
  },
];

interface Talk {
  /** Girl, Genie, girl, Genie. */
  lines: [string, string, string, string];
  dish: string;
  note: string;
}

/** The login page's conversations. Dishes, prices and ratings are from the Bengaluru menus. */
export const TALKS: Record<MoodId, Talk> = {
  chatpata: {
    lines: [
      "Yaar, kuch chatpata khane ka mann hai… par peanut nahi!",
      "Samajh gaya! Pani Puri? Chatpati bhi, aur peanut bhi nahi.",
      "Haan haan, wahi chahiye!",
      "Pehle bill dikhata hoon. Aap haan bologe, tabhi order hoga.",
    ],
    dish: "Pani Puri (Special), ₹92",
    note: "Urban Junction 109. No peanut listed.",
  },
  tired: {
    lines: [
      "Aaj office ne thaka diya… kuch ghar jaisa mil jaye?",
      "Aap aaram se baitho. Garma garam Dal Makhani kaisi rahegi?",
      "Bas, yahi chahiye tha.",
      "Ek baar bill dekh lo, phir haan bolna.",
    ],
    dish: "Dal Makhani, ₹286",
    note: "Grill Co 43. Rated 4.9.",
  },
  rain: {
    lines: [
      "Baarish ho rahi hai! Kuch garma garam ho jaye?",
      "Is mausam mein toh Pav Bhaji banti hai. Sirf ₹114!",
      "Wah, mood ban gaya!",
      "Bill taiyaar hai. Bas aapki haan chahiye.",
    ],
    dish: "Pav Bhaji (Large), ₹114",
    note: "Royal Darbar 61. Rated 4.9.",
  },
  happy: {
    lines: [
      "Promotion mil gaya! Muh meetha karna hai. Budget ₹200.",
      "Mubarak ho! Gulab Jamun? ₹148, budget ke andar.",
      "Perfect! Mangwa lo.",
      "Pehle bill dekh lo. Haan bologe, tabhi order hoga.",
    ],
    dish: "Gulab Jamun (Regular), ₹148",
    note: "Dosa Junction 7. Rated 4.8.",
  },
};
