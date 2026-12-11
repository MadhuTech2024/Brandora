import { ArrowLeft, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Button } from '../../components/ui/Button'
import { Container } from '../../components/ui/Container'

export function ComingSoonPage({ title, description }) {
  return (
    <main className="grid min-h-[70vh] place-items-center bg-slate-50 py-20">
      <Container>
        <div className="mx-auto max-w-xl text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-100 text-indigo-600">
            <Sparkles size={24} />
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
          <p className="mt-4 leading-7 text-slate-600">{description}</p>
          <Button as={Link} to="/" variant="secondary" className="mt-8">
            <ArrowLeft size={17} /> Back to home
          </Button>
        </div>
      </Container>
    </main>
  )
}
