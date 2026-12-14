import { useContext } from 'react'
import { FlatContext } from '../context/flatContext'

export function useFlat() {
  const context = useContext(FlatContext)
  if (!context) throw new Error('useFlat must be used inside <FlatProvider>')
  return context
}
