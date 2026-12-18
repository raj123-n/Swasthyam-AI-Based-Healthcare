import { NextRequest, NextResponse } from 'next/server';

interface SymptomAnalysis {
  severity: 'low' | 'medium' | 'high';
  possibleConditions: string[];
  recommendations: string[];
  urgencyLevel: string;
  recommendedDoctorTypes: string[];
}

interface SymptomRule {
  keywords: string[];
  severity: 'low' | 'medium' | 'high';
  conditions: string[];
  recommendations: string[];
  doctorTypes: string[];
}

const SYMPTOM_RULES: SymptomRule[] = [
  {
    keywords: [
      'chest pain',
      'shortness of breath',
      'difficulty breathing',
      'unconscious',
      'fainting',
      'severe bleeding',
      'seizure',
      'paralysis',
      'slurred speech',
    ],
    severity: 'high',
    conditions: [
      'Acute cardiopulmonary or neurological emergency',
      'Severe respiratory distress or circulatory event',
    ],
    recommendations: [
      'Seek emergency medical care immediately or visit the nearest hospital emergency room.',
      'Do not drive yourself; have someone accompany you or call local emergency services.',
      'Rest in a comfortable upright position while waiting for medical help.',
    ],
    doctorTypes: ['Cardiologist', 'General Physician'],
  },
  {
    keywords: ['cold', 'runny nose', 'sneezing', 'nasal', 'congestion', 'sore throat', 'chills'],
    severity: 'low',
    conditions: [
      'Common viral cold (Upper respiratory tract infection)',
      'Seasonal allergic rhinitis',
    ],
    recommendations: [
      'Stay well hydrated with warm fluids, water, and clear soups.',
      'Get adequate rest and consider steam inhalation or warm saline gargles for throat comfort.',
      'Monitor your temperature and consult a doctor if symptoms worsen or persist beyond 5–7 days.',
    ],
    doctorTypes: ['General Physician', 'ENT Specialist'],
  },
  {
    keywords: ['fever', 'high temperature', 'flu', 'body ache', 'shivering'],
    severity: 'medium',
    conditions: ['Viral fever / Influenza', 'Bacterial or seasonal infection'],
    recommendations: [
      'Monitor body temperature every 4–6 hours and drink plenty of fluids with electrolytes.',
      'Rest adequately and use lukewarm sponging if fever causes discomfort.',
      'Consult a physician promptly if fever exceeds 102°F (38.9°C) or lasts more than 3 days.',
    ],
    doctorTypes: ['General Physician', 'Pediatrician'],
  },
  {
    keywords: ['cough', 'phlegm', 'wheezing', 'throat'],
    severity: 'medium',
    conditions: ['Acute bronchitis or upper respiratory infection', 'Allergic airway irritation'],
    recommendations: [
      'Drink warm water and avoid exposure to smoke, dust, and cold air.',
      'Use a clean humidifier or inhale steam to loosen airway congestion.',
      'Seek medical evaluation if cough persists over 2 weeks or is accompanied by fever or breathlessness.',
    ],
    doctorTypes: ['General Physician', 'ENT Specialist'],
  },
  {
    keywords: ['headache', 'migraine', 'head pain', 'temple'],
    severity: 'low',
    conditions: ['Tension headache', 'Migraine or dehydration-related headache'],
    recommendations: [
      'Rest in a quiet, dimly lit room and ensure adequate hydration.',
      'Limit screen exposure and manage stress or eye strain.',
      'Consult a doctor if headaches are sudden, severe, or accompanied by vision changes or vomiting.',
    ],
    doctorTypes: ['General Physician', 'Neurologist'],
  },
  {
    keywords: ['stomach', 'abdomen', 'abdominal', 'nausea', 'vomit', 'diarrhea', 'acidity', 'gas'],
    severity: 'medium',
    conditions: ['Acute gastritis or indigestion', 'Gastroenteritis (stomach infection)'],
    recommendations: [
      'Sip oral rehydration solution (ORS) or clean water in small, frequent amounts.',
      'Eat bland, easy-to-digest foods (rice, bananas, toast) and avoid spicy or oily meals.',
      'Seek care promptly if you notice severe abdominal pain, persistent vomiting, or signs of dehydration.',
    ],
    doctorTypes: ['General Physician', 'Gastroenterologist'],
  },
  {
    keywords: ['dizzy', 'dizziness', 'vertigo', 'lightheaded', 'weakness', 'fatigue', 'tired'],
    severity: 'medium',
    conditions: ['Dehydration or low blood pressure', 'Nutritional deficiency (e.g., anemia) or viral fatigue'],
    recommendations: [
      'Sit or lie down immediately when feeling dizzy and hydrate with water or ORS.',
      'Avoid sudden standing movements and ensure regular balanced meals.',
      'Schedule a checkup to evaluate blood pressure, blood sugar, and hemoglobin levels.',
    ],
    doctorTypes: ['General Physician', 'Neurologist'],
  },
  {
    keywords: ['rash', 'itch', 'skin', 'allergy', 'hives', 'redness'],
    severity: 'low',
    conditions: ['Contact dermatitis or allergic skin reaction', 'Mild fungal or seasonal skin irritation'],
    recommendations: [
      'Keep the affected area clean and dry; avoid scratching or applying unprescribed creams.',
      'Wear loose, breathable cotton clothing.',
      'Consult a dermatologist if the rash spreads rapidly, blisters, or comes with fever or swelling.',
    ],
    doctorTypes: ['Dermatologist', 'General Physician'],
  },
];

function analyzeWithRules(symptoms: string): SymptomAnalysis {
  const normalized = symptoms.toLowerCase();
  const matched = SYMPTOM_RULES.filter((rule) =>
    rule.keywords.some((kw) => normalized.includes(kw))
  );

  if (matched.length === 0) {
    return {
      severity: 'low',
      possibleConditions: [
        'Mild non-specific symptoms or early viral/lifestyle strain',
        'General fatigue or environmental sensitivity',
      ],
      recommendations: [
        'Rest adequately, stay hydrated, and track how your symptoms change over the next 24–48 hours.',
        'Avoid self-medicating with antibiotics and consult a doctor if symptoms worsen or new symptoms appear.',
      ],
      urgencyLevel: 'Routine consultation recommended if symptoms persist beyond 2–3 days.',
      recommendedDoctorTypes: ['General Physician'],
    };
  }

  const severityRank = { low: 1, medium: 2, high: 3 };
  let highestSeverity: 'low' | 'medium' | 'high' = 'low';
  const conditions = new Set<string>();
  const recommendations = new Set<string>();
  const doctorTypes = new Set<string>();

  for (const rule of matched) {
    if (severityRank[rule.severity] > severityRank[highestSeverity]) {
      highestSeverity = rule.severity;
    }
    rule.conditions.forEach((c) => conditions.add(c));
    rule.recommendations.forEach((r) => recommendations.add(r));
    rule.doctorTypes.forEach((d) => doctorTypes.add(d));
  }

  const urgencyMap: Record<'low' | 'medium' | 'high', string> = {
    high: 'Immediate attention required — seek urgent medical care right away.',
    medium: 'Moderate — schedule a doctor visit within 24–48 hours, or sooner if symptoms worsen.',
    low: 'Low urgency — manage with rest and hydration; see a doctor if symptoms last more than 3–5 days.',
  };

  return {
    severity: highestSeverity,
    possibleConditions: Array.from(conditions).slice(0, 4),
    recommendations: Array.from(recommendations).slice(0, 5),
    urgencyLevel: urgencyMap[highestSeverity],
    recommendedDoctorTypes: Array.from(doctorTypes).slice(0, 3),
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const symptoms = typeof body?.symptoms === 'string' ? body.symptoms.trim() : '';

    if (!symptoms) {
      return NextResponse.json({ error: 'Symptoms description is required' }, { status: 400 });
    }

    const externalOllama =
      process.env.OLLAMA_URL ||
      (process.env.NEXT_PUBLIC_OLLAMA_URL &&
      !process.env.NEXT_PUBLIC_OLLAMA_URL.includes('127.0.0.1') &&
      !process.env.NEXT_PUBLIC_OLLAMA_URL.includes('localhost')
        ? process.env.NEXT_PUBLIC_OLLAMA_URL
        : '');

    if (externalOllama) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);
        const ollamaRes = await fetch(`${externalOllama.replace(/\/$/, '')}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: process.env.OLLAMA_MODEL || 'gemma3:1b',
            prompt: `Analyze these symptoms and return ONLY valid JSON with keys: severity ("low"|"medium"|"high"), possibleConditions (string[]), recommendations (string[]), urgencyLevel (string), recommendedDoctorTypes (string[]). Symptoms: ${symptoms}`,
            stream: false,
          }),
        });
        clearTimeout(timeoutId);

        if (ollamaRes.ok) {
          const data = await ollamaRes.json();
          const cleaned = String(data?.response || '')
            .replace(/```json\s*|```/g, '')
            .trim();
          const parsed = JSON.parse(cleaned);
          if (parsed?.severity && Array.isArray(parsed?.recommendations)) {
            return NextResponse.json(parsed);
          }
        }
      } catch (ollamaError) {
        console.warn('External Ollama unavailable, using built-in analyzer:', ollamaError);
      }
    }

    const analysis = analyzeWithRules(symptoms);
    return NextResponse.json(analysis);
  } catch (error) {
    console.error('Symptom analysis error:', error);
    return NextResponse.json(
      { error: 'Failed to analyze symptoms. Please try again.' },
      { status: 500 }
    );
  }
}
