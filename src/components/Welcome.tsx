"use client"
import React from 'react'
import {motion} from "motion/react"
import { ArrowRight, MessageCircle, MessageCircleAlertIcon, } from 'lucide-react'

function Welcome() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen text-center p-6">
        <motion.div
        initial={{opacity:0 ,y:-20 }}
        animate={{opacity:1 ,y:0 }}
        transition={{duration:0.6,delay:0.3}}
        className="flex items-center gap-3"
        >
             <MessageCircle className="w-10 h-10 text-green-600"/>
            <h1 className="text-4xl md:text-5xl font-extrabold text-green-700">
                ChatApp</h1>
               
        </motion.div>

        <motion.p
        initial={{opacity:0 ,y:10}}
        animate={{opacity:1 ,y:0 }}
        transition={{duration:0.6,delay:0.3}}
        className="mt-2 text-gray-700 text-lg md:text-xl max-w-lg"
        >
     Realtime chat app  for your better message being delivered
        </motion.p>

        <motion.div
        initial={{opacity:0 ,scale:0.9}}
        animate={{opacity:1 ,scale:1}}
        transition={{duration:0.6,delay:0.5}}
        className="mt-10 flex items-center justify-center gap-10 "
        >
             <MessageCircleAlertIcon className="w-24 h-24 md:w-32 md:h-32 text-green-600"/>
               
        </motion.div>

        <motion.button
          initial={{opacity:0 ,y:20}}
        animate={{opacity:1 ,y:0}}
        transition={{duration:0.6,delay:0.8}}
        className='inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white 
        font-semibold py-3 px-8 rounded-3xl shadow-md transition-all duration-200 mt-10'
        >
        Next
        <ArrowRight/>
        </motion.button>
        </div>
  )
}

export default Welcome