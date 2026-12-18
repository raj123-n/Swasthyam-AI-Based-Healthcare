"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Calendar, ArrowRight, Heart, Shield, Droplet, Apple, Brain, CheckCircle2 } from "lucide-react"

interface HealthTip {
  id: number
  date: string
  title: string
  description: string
  fullContent: string[]
  category: "Nutrition" | "Prevention" | "Exercise" | "Mental Health"
  icon: React.ReactNode
}

const healthTips: HealthTip[] = [
  {
    id: 1,
    date: "March 12, 2025",
    title: "Staying Hydrated During Summer",
    description:
      "Drinking enough water is essential, especially during hot weather. Aim for at least 8 glasses of water daily.",
    fullContent: [
      "Heat and outdoor physical work rapidly deplete fluids and electrolytes. Carry clean drinking water whenever traveling or working outside.",
      "Include natural fluids like buttermilk, coconut water, or ORS (Oral Rehydration Solution) during peak afternoon heat.",
      "Watch for early signs of dehydration such as dry mouth, dark-colored urine, fatigue, or dizziness.",
    ],
    icon: <Droplet className="h-8 w-8 text-blue-500" />,
    category: "Nutrition",
  },
  {
    id: 2,
    date: "March 11, 2025",
    title: "Preventing Common Infections",
    description:
      "Wash your hands regularly with soap and water for at least 20 seconds to prevent the spread of infections.",
    fullContent: [
      "Always wash hands with soap before preparing or eating food, after using the restroom, and after caring for anyone who is unwell.",
      "Boil or filter drinking water from unverified sources to prevent waterborne illnesses like typhoid and diarrhea.",
      "Keep wounds covered with clean dressings and seek medical evaluation if redness or swelling spreads.",
    ],
    icon: <Shield className="h-8 w-8 text-green-500" />,
    category: "Prevention",
  },
  {
    id: 3,
    date: "March 10, 2025",
    title: "Benefits of Seasonal Fruits",
    description: "Eating seasonal fruits provides essential vitamins and minerals that help boost your immune system.",
    fullContent: [
      "Locally grown seasonal fruits such as guava, papaya, mango, and citrus fruits are fresher, more affordable, and richer in vitamin C and antioxidants.",
      "Wash all fruits thoroughly in clean running water before eating or peeling.",
      "Pairing fruits with whole grains and lentils supports steady energy and stronger immunity for children and seniors alike.",
    ],
    icon: <Apple className="h-8 w-8 text-red-500" />,
    category: "Nutrition",
  },
  {
    id: 4,
    date: "March 9, 2025",
    title: "Simple Exercises for Heart Health",
    description:
      "Just 30 minutes of walking daily can significantly improve your heart health and reduce the risk of heart disease.",
    fullContent: [
      "Brisk walking, light stretching, and morning mobility exercises strengthen the heart muscle and help regulate blood pressure and blood sugar.",
      "If you are new to exercise or managing chronic joint pain, start with 10–15 minutes twice a day and gradually increase.",
      "Wear supportive footwear and stay hydrated before and after physical activity.",
    ],
    icon: <Heart className="h-8 w-8 text-red-500" />,
    category: "Exercise",
  },
  {
    id: 5,
    date: "March 8, 2025",
    title: "Managing Daily Stress & Sleep",
    description:
      "Consistent sleep schedules and 10 minutes of deep breathing help lower stress hormones and support mental well-being.",
    fullContent: [
      "Aim for 7–8 hours of regular sleep each night by sleeping and waking at consistent times.",
      "Practice slow deep breathing (inhale 4 seconds, exhale 6 seconds) whenever feeling overwhelmed or anxious.",
      "Stay connected with family and community members, and speak openly with a doctor if persistent sadness or sleeplessness lasts over two weeks.",
    ],
    icon: <Brain className="h-8 w-8 text-purple-500" />,
    category: "Mental Health",
  },
  {
    id: 6,
    date: "March 7, 2025",
    title: "Mosquito-Borne Disease Prevention",
    description:
      "Eliminate standing water around your home and use bed nets to protect your family from dengue and malaria.",
    fullContent: [
      "Empty and scrub water storage containers, flower pots, and coolers at least once a week so mosquitoes cannot breed.",
      "Use insecticide-treated bed nets at night and wear long-sleeved light clothing during dusk and dawn.",
      "If anyone develops sudden high fever with severe headache or body pain, consult a physician promptly.",
    ],
    icon: <Shield className="h-8 w-8 text-emerald-600" />,
    category: "Prevention",
  },
  {
    id: 7,
    date: "March 6, 2025",
    title: "Morning Flexibility & Joint Care",
    description:
      "Gentle daily stretching keeps joints mobile, reduces lower back stiffness, and prevents everyday injuries.",
    fullContent: [
      "Spend 10 minutes every morning doing gentle neck, shoulder, back, and knee mobility stretches.",
      "Bend from your knees rather than your waist when lifting heavy loads to protect your lower spine.",
      "Include calcium-rich foods like milk, curd, ragi, and leafy greens to support bone strength.",
    ],
    icon: <Heart className="h-8 w-8 text-orange-500" />,
    category: "Exercise",
  },
  {
    id: 8,
    date: "March 5, 2025",
    title: "Mindfulness & Community Support",
    description:
      "Sharing concerns early and taking short mindful breaks improves emotional resilience for patients and caregivers.",
    fullContent: [
      "Caregivers also need rest—schedule short breaks during the day and ask family members to share responsibilities.",
      "Spending 15 minutes outdoors in natural sunlight boosts mood and helps maintain healthy vitamin D levels.",
      "Reach out to local health workers or book a consultation whenever stress affects appetite, sleep, or daily focus.",
    ],
    icon: <Brain className="h-8 w-8 text-indigo-500" />,
    category: "Mental Health",
  },
]

const categories = ["All Tips", "Nutrition", "Prevention", "Exercise", "Mental Health"] as const
const ITEMS_PER_PAGE = 4

export default function AwarenessPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>("All Tips")
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [activeTip, setActiveTip] = useState<HealthTip | null>(null)
  const [campModalOpen, setCampModalOpen] = useState(false)
  const [learnMoreOpen, setLearnMoreOpen] = useState(false)
  const [campName, setCampName] = useState("")
  const [campPhone, setCampPhone] = useState("")
  const [campRegistered, setCampRegistered] = useState(false)

  const filteredTips =
    selectedCategory === "All Tips"
      ? healthTips
      : healthTips.filter((tip) => tip.category === selectedCategory)

  const totalPages = Math.max(1, Math.ceil(filteredTips.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTips = filteredTips.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  )

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category)
    setCurrentPage(1)
  }

  const handleCampSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!campName.trim() || !campPhone.trim()) return
    setCampRegistered(true)
  }

  return (
    <main className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-green-50 border-b">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-2">
              <ArrowLeft className="h-5 w-5 text-green-600" />
              <span className="text-green-800 font-medium">Back to Home</span>
            </Link>
          </div>
          <h1 className="text-xl font-bold text-green-800">Health Awareness</h1>
          <div className="w-24"></div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-green-800 mb-2">Daily Health Tips</h2>
          <p className="text-green-700">
            Stay informed with the latest health information and tips for you and your family.
          </p>
        </div>

        {/* Filter/Category Section */}
        <div className="flex flex-wrap gap-2 mb-8">
          {categories.map((category) => (
            <Button
              key={category}
              variant="outline"
              onClick={() => handleCategoryChange(category)}
              className={
                selectedCategory === category
                  ? "bg-green-600 text-white border-green-600 hover:bg-green-700 hover:text-white"
                  : "border-green-200 hover:bg-green-50"
              }
            >
              {category}
            </Button>
          ))}
        </div>

        {/* Health Tips Grid */}
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {paginatedTips.map((tip) => (
            <Card key={tip.id} className="border-green-100 overflow-hidden flex flex-col justify-between">
              <div>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      {tip.icon}
                      <div>
                        <CardTitle className="text-xl text-green-800">{tip.title}</CardTitle>
                        <CardDescription className="flex items-center gap-1 text-sm">
                          <Calendar className="h-3 w-3" /> {tip.date}
                        </CardDescription>
                      </div>
                    </div>
                    <span className="text-xs font-medium px-2 py-1 bg-green-100 text-green-800 rounded-full">
                      {tip.category}
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-gray-700">{tip.description}</p>
                </CardContent>
              </div>
              <CardFooter className="bg-green-50 border-t border-green-100">
                <Button
                  variant="ghost"
                  className="text-green-700 p-0 hover:text-green-800 hover:bg-transparent"
                  onClick={() => setActiveTip(tip)}
                >
                  Read More <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>

        {/* Health Campaign Section */}
        <Card className="border-green-100 bg-green-50 mb-8">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="md:w-2/3">
                <h3 className="text-xl font-bold text-green-800 mb-2">
                  Upcoming Health Campaign: Diabetes Awareness
                </h3>
                <p className="text-green-700 mb-4">
                  Join our free diabetes screening and awareness camp in your village on March 20, 2025. Learn about
                  prevention, early detection, and management of diabetes.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => {
                      setCampRegistered(false)
                      setCampModalOpen(true)
                    }}
                  >
                    Register for Camp
                  </Button>
                  <Button
                    variant="outline"
                    className="border-green-600 text-green-700"
                    onClick={() => setLearnMoreOpen(true)}
                  >
                    Learn More
                  </Button>
                </div>
              </div>
              <div className="md:w-1/3 flex justify-center">
                <div className="w-32 h-32 rounded-full bg-green-200 flex items-center justify-center">
                  <Calendar className="h-16 w-16 text-green-700" />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Pagination */}
        <div className="flex justify-center mt-8">
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="border-green-200"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <Button
                key={pageNum}
                variant="outline"
                onClick={() => setCurrentPage(pageNum)}
                className={
                  safePage === pageNum
                    ? "bg-green-600 text-white border-green-600 hover:bg-green-700 hover:text-white"
                    : "border-green-200 hover:bg-green-50"
                }
              >
                {pageNum}
              </Button>
            ))}
            <Button
              variant="outline"
              className="border-green-200"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* Read More Dialog */}
      <Dialog open={Boolean(activeTip)} onOpenChange={(open) => !open && setActiveTip(null)}>
        <DialogContent className="sm:max-w-lg">
          {activeTip && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 text-xs font-medium text-green-700 mb-1">
                  <span className="px-2 py-0.5 bg-green-100 rounded-full">{activeTip.category}</span>
                  <span>{activeTip.date}</span>
                </div>
                <DialogTitle className="text-green-800">{activeTip.title}</DialogTitle>
                <DialogDescription>{activeTip.description}</DialogDescription>
              </DialogHeader>
              <ul className="space-y-2 list-disc pl-5 text-sm text-gray-700 my-2">
                {activeTip.fullContent.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" asChild>
                  <Link href="/symptoms">Check Symptoms</Link>
                </Button>
                <Button className="bg-green-600 hover:bg-green-700" asChild>
                  <Link href="/appointments">Book Appointment</Link>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Register for Camp Dialog */}
      <Dialog open={campModalOpen} onOpenChange={setCampModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-green-800">Register for Diabetes Awareness Camp</DialogTitle>
            <DialogDescription>
              Free screening on March 20, 2025 (9:00 AM – 2:00 PM) at the Village Health Center.
            </DialogDescription>
          </DialogHeader>
          {campRegistered ? (
            <div className="py-4 text-center space-y-3">
              <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
              <p className="font-medium text-green-800">
                Thank you, {campName}! You are registered for the camp.
              </p>
              <p className="text-sm text-gray-600">
                Please arrive 15 minutes early and bring any recent medical prescriptions.
              </p>
              <Button className="bg-green-600 hover:bg-green-700" onClick={() => setCampModalOpen(false)}>
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleCampSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="campName">Full Name</Label>
                <Input
                  id="campName"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  placeholder="Enter your name"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="campPhone">Phone Number</Label>
                <Input
                  id="campPhone"
                  value={campPhone}
                  onChange={(e) => setCampPhone(e.target.value)}
                  placeholder="10-digit phone number"
                  required
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCampModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  Confirm Registration
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Learn More Dialog */}
      <Dialog open={learnMoreOpen} onOpenChange={setLearnMoreOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-green-800">About the Diabetes Awareness Camp</DialogTitle>
            <DialogDescription>
              Early screening helps detect high blood sugar before complications develop.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm text-gray-700">
            <p>
              <strong>Free Services Included:</strong> Fasting & random blood glucose testing, blood pressure check,
              BMI assessment, and personalized diet counseling.
            </p>
            <p>
              <strong>Who Should Attend:</strong> Adults aged 30+, individuals with family history of diabetes, or anyone
              experiencing increased thirst, frequent urination, or unexplained fatigue.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLearnMoreOpen(false)}>
              Close
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => {
                setLearnMoreOpen(false)
                setCampRegistered(false)
                setCampModalOpen(true)
              }}
            >
              Register Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
