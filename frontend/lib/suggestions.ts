import { indianHour } from "./format";

interface Suggestions {
  greeting: string;
  messages: string[];
}

/** Ideas for an empty chat. The last one is always in Hinglish. */
export function suggestionsFor(hour = indianHour()): Suggestions {
  if (hour >= 5 && hour < 11) {
    return {
      greeting: "Good morning. What's for breakfast?",
      messages: [
        "A masala dosa, delivered quickly",
        "Idli sambar for two",
        "A light breakfast under ₹200",
        "Nashte mein kuch garam aur halka chahiye",
      ],
    };
  }
  if (hour >= 11 && hour < 16) {
    return {
      greeting: "Lunch time. What do you feel like?",
      messages: [
        "Something spicy under ₹300",
        "A veg thali that arrives within 40 minutes",
        "Biryani from the best rated place",
        "Lunch ke liye kuch teekha, 250 ke andar",
      ],
    };
  }
  if (hour >= 16 && hour < 19) {
    return {
      greeting: "Good evening. Time for a snack?",
      messages: [
        "Pani puri from somewhere well rated",
        "Two vada pav",
        "Something sweet under ₹150",
        "Shaam ke liye chatpata snack dikhao",
      ],
    };
  }
  if (hour >= 19 && hour < 23) {
    return {
      greeting: "Dinner time. What are you craving?",
      messages: [
        "Paneer and rice for two under ₹700",
        "A biryani that isn't too spicy",
        "Something healthy with a high rating",
        "Aaj dinner mein kuch mazedaar mangwao",
      ],
    };
  }
  return {
    greeting: "Up late? Let's find you something.",
    messages: [
      "The fastest thing you can deliver",
      "A chocolate brownie or something sweet",
      "Fried rice under ₹250",
      "Bhook lagi hai, jaldi kuch dikhao",
    ],
  };
}
