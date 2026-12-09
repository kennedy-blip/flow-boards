import { createRouter, createWebHashHistory } from 'vue-router'
import { useBoardStore } from '../stores/board.js'

const shell = { render: () => null }

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: shell },
    { path: '/board/:boardId', component: shell },
    { path: '/share/:code?', component: shell }
  ]
})

router.beforeEach((to) => {
  if (to.params.boardId) {
    const board = useBoardStore()
    if (board.ready && board.state.boards[to.params.boardId]) board.setActiveBoard(to.params.boardId)
    else board.activeBoardId = to.params.boardId
  }
  return true
})

export default router
