import { useState } from 'react'

// O formulário guarda texto enquanto se escreve. Converter os números apenas na submissão.
export function useFields(initial) {
  const [values, setValues] = useState(initial)
  function field(name) {
    return {
      name, value: values[name],
      onChange(event) {
        const value = event.target.value
        setValues(previous => ({ ...previous, [name]: value }))
      },
    }
  }
  return { values, field }
}
