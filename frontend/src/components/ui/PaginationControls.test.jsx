import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { PaginationControls } from './PaginationControls'

describe('PaginationControls', () => {
  it('uses the server next and previous links to guard page navigation', () => {
    const onPageChange = vi.fn()
    render(
      <PaginationControls
        data={{
          count: 25,
          next: 'https://api.example.test/items/?page=3',
          previous: 'https://api.example.test/items/?page=1',
          results: [],
        }}
        page={2}
        onPageChange={onPageChange}
      />,
    )

    expect(screen.getByRole('status')).toHaveTextContent('Page 2 · 25 total results')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(onPageChange).toHaveBeenCalledWith(3)
  })

  it('does not render controls for unpaginated responses', () => {
    const { container } = render(
      <PaginationControls data={[]} page={1} onPageChange={vi.fn()} />,
    )

    expect(container).toBeEmptyDOMElement()
  })
})
