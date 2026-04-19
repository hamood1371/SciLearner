import { db, questionsTable } from "./index";
import { sql } from "drizzle-orm";

const questions = [
  // ─── PHYSICS - EASY ───────────────────────────────────────────────────────
  { subject: "physics", difficulty: "easy", questionText: "What is the SI unit of force?", options: ["Newton", "Joule", "Watt", "Pascal"], correctIndex: 0, explanation: "The Newton (N) is the SI unit of force, defined as the force needed to accelerate 1 kg by 1 m/s²." },
  { subject: "physics", difficulty: "easy", questionText: "What type of energy does a moving object possess?", options: ["Potential energy", "Kinetic energy", "Thermal energy", "Chemical energy"], correctIndex: 1, explanation: "Kinetic energy is the energy an object has due to its motion." },
  { subject: "physics", difficulty: "easy", questionText: "Which of these is a vector quantity?", options: ["Speed", "Temperature", "Mass", "Velocity"], correctIndex: 3, explanation: "Velocity is a vector because it has both magnitude and direction. Speed only has magnitude." },
  { subject: "physics", difficulty: "easy", questionText: "What is the approximate value of gravitational acceleration on Earth?", options: ["9.8 m/s²", "8.9 m/s²", "10.8 m/s²", "6.7 m/s²"], correctIndex: 0, explanation: "Earth's gravitational acceleration is approximately 9.8 m/s² (often rounded to 10 m/s²)." },
  { subject: "physics", difficulty: "easy", questionText: "Sound travels fastest through which medium?", options: ["Vacuum", "Air", "Water", "Steel"], correctIndex: 3, explanation: "Sound travels fastest through solids because particles are closely packed, enabling faster vibration transfer." },
  { subject: "physics", difficulty: "easy", questionText: "What does an ammeter measure?", options: ["Voltage", "Current", "Resistance", "Power"], correctIndex: 1, explanation: "An ammeter measures electric current in amperes and is connected in series in a circuit." },

  // ─── PHYSICS - MEDIUM ─────────────────────────────────────────────────────
  { subject: "physics", difficulty: "medium", questionText: "A car travels 100 m in 5 s. What is its average speed?", options: ["10 m/s", "20 m/s", "50 m/s", "500 m/s"], correctIndex: 1, explanation: "Average speed = distance / time = 100 / 5 = 20 m/s." },
  { subject: "physics", difficulty: "medium", questionText: "According to Newton's Third Law, action and reaction forces are:", options: ["Equal and in the same direction", "Unequal and opposite", "Equal and opposite", "Equal and perpendicular"], correctIndex: 2, explanation: "Newton's Third Law states every action has an equal and opposite reaction." },
  { subject: "physics", difficulty: "medium", questionText: "What is the unit of electrical resistance?", options: ["Ampere", "Volt", "Ohm", "Watt"], correctIndex: 2, explanation: "Electrical resistance is measured in Ohms (Ω), named after Georg Simon Ohm." },
  { subject: "physics", difficulty: "medium", questionText: "Which electromagnetic wave has the highest frequency?", options: ["Radio waves", "Infrared", "Visible light", "Gamma rays"], correctIndex: 3, explanation: "Gamma rays have the highest frequency and shortest wavelength in the electromagnetic spectrum." },
  { subject: "physics", difficulty: "medium", questionText: "What happens to pressure when volume decreases at constant temperature? (Boyle's Law)", options: ["Pressure decreases", "Pressure stays the same", "Pressure increases", "Pressure becomes zero"], correctIndex: 2, explanation: "Boyle's Law states pressure and volume are inversely proportional at constant temperature." },
  { subject: "physics", difficulty: "medium", questionText: "A 10 kg object is lifted 5 m. What is the work done against gravity? (g = 10 m/s²)", options: ["500 J", "50 J", "100 J", "5 J"], correctIndex: 0, explanation: "Work = mgh = 10 × 10 × 5 = 500 J." },

  // ─── PHYSICS - HARD ───────────────────────────────────────────────────────
  { subject: "physics", difficulty: "hard", questionText: "A photon has energy E = 4 eV. What is its frequency? (h = 4×10⁻¹⁵ eV·s)", options: ["10¹⁵ Hz", "10¹² Hz", "10¹⁸ Hz", "10⁹ Hz"], correctIndex: 0, explanation: "E = hf → f = E/h = 4 / (4×10⁻¹⁵) = 10¹⁵ Hz." },
  { subject: "physics", difficulty: "hard", questionText: "Which quantity is conserved in an elastic collision?", options: ["Kinetic energy only", "Momentum only", "Both kinetic energy and momentum", "Neither"], correctIndex: 2, explanation: "In elastic collisions both kinetic energy and momentum are conserved." },
  { subject: "physics", difficulty: "hard", questionText: "What is the escape velocity from Earth's surface? (approximately)", options: ["7.9 km/s", "11.2 km/s", "16.7 km/s", "3.0 km/s"], correctIndex: 1, explanation: "Earth's escape velocity is approximately 11.2 km/s." },
  { subject: "physics", difficulty: "hard", questionText: "In special relativity, what happens to the mass of an object as it approaches the speed of light?", options: ["It decreases to zero", "It remains constant", "It increases toward infinity", "It becomes negative"], correctIndex: 2, explanation: "Relativistic mass increases as velocity approaches c: m = m₀/√(1-v²/c²)." },
  { subject: "physics", difficulty: "hard", questionText: "Which of these correctly states Heisenberg's Uncertainty Principle?", options: ["ΔxΔp ≥ ℏ/2", "ΔxΔv ≥ h", "ΔEΔt ≤ ℏ", "ΔxΔp = 0"], correctIndex: 0, explanation: "Heisenberg's Uncertainty Principle: ΔxΔp ≥ ℏ/2, meaning position and momentum cannot both be precisely known." },

  // ─── BIOLOGY - EASY ───────────────────────────────────────────────────────
  { subject: "biology", difficulty: "easy", questionText: "What is the powerhouse of the cell?", options: ["Nucleus", "Ribosome", "Mitochondria", "Endoplasmic reticulum"], correctIndex: 2, explanation: "Mitochondria produce ATP through cellular respiration, earning the nickname 'powerhouse of the cell'." },
  { subject: "biology", difficulty: "easy", questionText: "Which molecule carries genetic information in most organisms?", options: ["RNA", "DNA", "Protein", "Lipid"], correctIndex: 1, explanation: "DNA (deoxyribonucleic acid) stores genetic information and is passed from parent to offspring." },
  { subject: "biology", difficulty: "easy", questionText: "What process do plants use to make food using sunlight?", options: ["Respiration", "Fermentation", "Photosynthesis", "Transpiration"], correctIndex: 2, explanation: "Photosynthesis converts light energy, CO₂, and water into glucose and oxygen." },
  { subject: "biology", difficulty: "easy", questionText: "What is the basic structural and functional unit of life?", options: ["Organ", "Tissue", "Cell", "Organism"], correctIndex: 2, explanation: "The cell is the smallest unit capable of performing all life functions." },
  { subject: "biology", difficulty: "easy", questionText: "How many chambers does a human heart have?", options: ["2", "3", "4", "6"], correctIndex: 2, explanation: "The human heart has 4 chambers: two atria and two ventricles." },
  { subject: "biology", difficulty: "easy", questionText: "Which organ filters blood and produces urine?", options: ["Liver", "Lungs", "Kidneys", "Spleen"], correctIndex: 2, explanation: "The kidneys filter blood, removing waste products and excess water as urine." },

  // ─── BIOLOGY - MEDIUM ─────────────────────────────────────────────────────
  { subject: "biology", difficulty: "medium", questionText: "What type of reproduction involves only one parent?", options: ["Sexual reproduction", "Asexual reproduction", "Fertilization", "Cross-pollination"], correctIndex: 1, explanation: "Asexual reproduction produces offspring from a single parent without the fusion of gametes." },
  { subject: "biology", difficulty: "medium", questionText: "What is the role of ribosomes in a cell?", options: ["Energy production", "Protein synthesis", "DNA replication", "Lipid storage"], correctIndex: 1, explanation: "Ribosomes translate mRNA into proteins — they are the site of protein synthesis." },
  { subject: "biology", difficulty: "medium", questionText: "Which blood type is the universal donor?", options: ["AB+", "AB-", "O+", "O-"], correctIndex: 3, explanation: "O- blood lacks A, B, and Rh antigens, making it compatible with any blood type." },
  { subject: "biology", difficulty: "medium", questionText: "What is osmosis?", options: ["Movement of solutes through a membrane", "Movement of water from high to low concentration", "Active transport of ions", "Diffusion of large molecules"], correctIndex: 1, explanation: "Osmosis is the passive movement of water across a semipermeable membrane from high to low water concentration." },
  { subject: "biology", difficulty: "medium", questionText: "What is the function of white blood cells?", options: ["Carry oxygen", "Fight infection", "Clot blood", "Carry nutrients"], correctIndex: 1, explanation: "White blood cells (leukocytes) are part of the immune system and help fight infections." },
  { subject: "biology", difficulty: "medium", questionText: "During which phase of mitosis do chromosomes line up at the cell's equator?", options: ["Prophase", "Anaphase", "Metaphase", "Telophase"], correctIndex: 2, explanation: "In Metaphase, chromosomes align along the metaphase plate (cell equator) before being pulled apart." },

  // ─── BIOLOGY - HARD ───────────────────────────────────────────────────────
  { subject: "biology", difficulty: "hard", questionText: "In the lac operon model, what molecule acts as the inducer?", options: ["Glucose", "Lactose (allolactose)", "Repressor protein", "RNA polymerase"], correctIndex: 1, explanation: "Allolactose (derived from lactose) binds the repressor, preventing it from blocking transcription." },
  { subject: "biology", difficulty: "hard", questionText: "What is the Krebs cycle's primary function?", options: ["Break down glucose into pyruvate", "Produce ATP directly via substrate-level phosphorylation and generate electron carriers", "Synthesize glucose from CO₂", "Convert pyruvate to acetyl-CoA only"], correctIndex: 1, explanation: "The Krebs cycle generates NADH, FADH₂, some ATP, and CO₂ from acetyl-CoA, feeding the electron transport chain." },
  { subject: "biology", difficulty: "hard", questionText: "Which type of mutation causes a reading frameshift?", options: ["Point substitution", "Insertion or deletion of a single base", "Missense mutation", "Silent mutation"], correctIndex: 1, explanation: "Insertion or deletion of a base pair shifts the reading frame, altering all downstream codons." },
  { subject: "biology", difficulty: "hard", questionText: "Which immunoglobulin is the most abundant antibody in human serum?", options: ["IgA", "IgM", "IgG", "IgE"], correctIndex: 2, explanation: "IgG accounts for approximately 75% of serum antibodies and provides long-term immunity." },
  { subject: "biology", difficulty: "hard", questionText: "What enzyme unwinds the DNA double helix during replication?", options: ["DNA polymerase", "Ligase", "Primase", "Helicase"], correctIndex: 3, explanation: "Helicase breaks hydrogen bonds between base pairs, unwinding the double helix ahead of the replication fork." },

  // ─── CHEMISTRY - EASY ─────────────────────────────────────────────────────
  { subject: "chemistry", difficulty: "easy", questionText: "What is the chemical formula for water?", options: ["HO", "H₂O", "H₂O₂", "OH"], correctIndex: 1, explanation: "Water consists of two hydrogen atoms covalently bonded to one oxygen atom: H₂O." },
  { subject: "chemistry", difficulty: "easy", questionText: "What is the atomic number of carbon?", options: ["4", "6", "8", "12"], correctIndex: 1, explanation: "Carbon has 6 protons in its nucleus, giving it atomic number 6." },
  { subject: "chemistry", difficulty: "easy", questionText: "Which of these is an example of a physical change?", options: ["Burning wood", "Rusting iron", "Melting ice", "Cooking an egg"], correctIndex: 2, explanation: "Melting ice is a physical change — it changes state but not chemical composition. The others involve new substances." },
  { subject: "chemistry", difficulty: "easy", questionText: "What is the pH of a neutral solution at 25°C?", options: ["0", "7", "14", "1"], correctIndex: 1, explanation: "A pH of 7 indicates a neutral solution where [H⁺] = [OH⁻] = 10⁻⁷ mol/L." },
  { subject: "chemistry", difficulty: "easy", questionText: "Which element has the symbol Na?", options: ["Nickel", "Nitrogen", "Sodium", "Neon"], correctIndex: 2, explanation: "Na comes from 'Natrium', the Latin name for sodium." },
  { subject: "chemistry", difficulty: "easy", questionText: "What are the products of a neutralization reaction between an acid and a base?", options: ["Acid + Metal", "Salt + Water", "Gas + Precipitate", "Oxide + Acid"], correctIndex: 1, explanation: "Acid + Base → Salt + Water is the classic neutralization reaction." },

  // ─── CHEMISTRY - MEDIUM ───────────────────────────────────────────────────
  { subject: "chemistry", difficulty: "medium", questionText: "What is Avogadro's number?", options: ["6.022 × 10²³", "3.14 × 10²³", "9.8 × 10²³", "1.6 × 10⁻¹⁹"], correctIndex: 0, explanation: "Avogadro's number (6.022 × 10²³) is the number of particles in one mole of a substance." },
  { subject: "chemistry", difficulty: "medium", questionText: "Which type of bond involves sharing of electron pairs between atoms?", options: ["Ionic bond", "Metallic bond", "Covalent bond", "Hydrogen bond"], correctIndex: 2, explanation: "Covalent bonds form when atoms share electron pairs, commonly occurring between non-metals." },
  { subject: "chemistry", difficulty: "medium", questionText: "What is oxidation in terms of electrons?", options: ["Gain of electrons", "Loss of electrons", "Sharing of electrons", "Transfer of protons"], correctIndex: 1, explanation: "Oxidation is the loss of electrons. Remember OIL RIG: Oxidation Is Loss, Reduction Is Gain." },
  { subject: "chemistry", difficulty: "medium", questionText: "Which gas is produced when zinc reacts with hydrochloric acid?", options: ["Oxygen", "Carbon dioxide", "Chlorine", "Hydrogen"], correctIndex: 3, explanation: "Zn + 2HCl → ZnCl₂ + H₂. Hydrogen gas is released and burns with a squeaky pop." },
  { subject: "chemistry", difficulty: "medium", questionText: "What is the electron configuration of oxygen (Z=8)?", options: ["1s² 2s² 2p⁴", "1s² 2s² 2p⁶", "1s² 2s⁴ 2p²", "1s² 2p⁶"], correctIndex: 0, explanation: "Oxygen has 8 electrons: 2 in 1s, 2 in 2s, and 4 in 2p." },
  { subject: "chemistry", difficulty: "medium", questionText: "What is the molarity of a solution containing 2 moles of NaCl in 500 mL of water?", options: ["1 M", "2 M", "4 M", "0.5 M"], correctIndex: 2, explanation: "Molarity = moles / litres = 2 / 0.5 = 4 mol/L." },

  // ─── CHEMISTRY - HARD ─────────────────────────────────────────────────────
  { subject: "chemistry", difficulty: "hard", questionText: "What is the hybridization of carbon in benzene?", options: ["sp", "sp²", "sp³", "sp³d"], correctIndex: 1, explanation: "Carbon in benzene is sp² hybridized, forming a planar ring with delocalized π electrons." },
  { subject: "chemistry", difficulty: "hard", questionText: "For a reaction with rate law: rate = k[A]²[B], what is the overall order?", options: ["2", "3", "1", "4"], correctIndex: 1, explanation: "Overall order = sum of all exponents = 2 + 1 = 3 (third order)." },
  { subject: "chemistry", difficulty: "hard", questionText: "Which thermodynamic condition guarantees a spontaneous reaction at all temperatures?", options: ["ΔH > 0, ΔS > 0", "ΔH < 0, ΔS < 0", "ΔH < 0, ΔS > 0", "ΔH > 0, ΔS < 0"], correctIndex: 2, explanation: "ΔG = ΔH - TΔS. When ΔH < 0 and ΔS > 0, ΔG is always negative (spontaneous at all temperatures)." },
  { subject: "chemistry", difficulty: "hard", questionText: "What is the conjugate base of H₂PO₄⁻?", options: ["H₃PO₄", "HPO₄²⁻", "PO₄³⁻", "H₂PO₄"], correctIndex: 1, explanation: "H₂PO₄⁻ donates a proton to form HPO₄²⁻, its conjugate base." },
  { subject: "chemistry", difficulty: "hard", questionText: "Which statement about SN1 reactions is correct?", options: ["They proceed via a concerted mechanism", "They are favoured by primary substrates", "They involve a carbocation intermediate", "They are second-order reactions"], correctIndex: 2, explanation: "SN1 reactions proceed via a planar carbocation intermediate and are first-order, favoured by tertiary substrates." },
];

async function seed() {
  console.log("Seeding questions...");
  // Clear and re-seed
  await db.execute(sql`TRUNCATE TABLE questions RESTART IDENTITY CASCADE`);

  for (const q of questions) {
    await db.insert(questionsTable).values(q);
  }
  console.log(`Seeded ${questions.length} questions.`);
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
