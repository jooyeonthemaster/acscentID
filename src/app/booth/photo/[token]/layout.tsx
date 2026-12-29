import EmbedHeight from '@/components/booth/EmbedHeight'

// neander.co.kr 이 품을 때 높이를 알린다(src/components/booth/EmbedHeight.tsx)
export default function ResultLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <EmbedHeight />
    </>
  )
}
