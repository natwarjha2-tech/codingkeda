export type Course = {
  id: string;
  name: string;
  tag: string;
  emoji: string;
  desc: string;
  slug: string; // used for payment redirect
};

// Add new courses here — automatically works in search
const COURSES: Course[] = [
  {
    id: "zenalpha",
    name: "ZenAlpha",
    tag: "For Class 1–5",
    emoji: "⚡",
    desc: "AI, Green Technology, Cyber Safety and Robotics fundamentals.",
    slug: "ZenAlpha Package",
  },
];

export default COURSES;
