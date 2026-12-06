// SPDX-License-Identifier: AGPL-3.0-only
// A persistent pool for the seven independent voice jobs. The producer joins a batch
// before mixing, changing latches or handing the block to the audio thread.
#pragma once
#include <array>
#include <atomic>
#include <condition_variable>
#include <cstdint>
#include <mutex>
#include <thread>

class VoiceJobs {
  public:
    using Run = void (*)(void *, int);
    VoiceJobs(void *owner, Run run) : owner_(owner), run_(run) {
        for (auto &t : workers_)
            t = std::thread([this] { worker(); });
    }
    ~VoiceJobs() {
        {
            std::lock_guard<std::mutex> lock(mutex_);
            stop_ = true;
        }
        begin_.notify_all();
        for (auto &t : workers_)
            t.join();
    }
    void render() {
        {
            std::lock_guard<std::mutex> lock(mutex_);
            next_.store(0, std::memory_order_relaxed);
            waiting_ = workers_.size();
            ++generation_;
        }
        begin_.notify_all();
        drain();
        std::unique_lock<std::mutex> lock(mutex_);
        done_.wait(lock, [this] { return waiting_ == 0; });
    }

  private:
    // The heavier tom, snare and kick groups lead the batch. Each group's state
    // and output planes are disjoint. The mix still visits voices in jack order.
    static constexpr int jobCount = 7;
    void drain() {
        for (int j; (j = next_.fetch_add(1, std::memory_order_relaxed)) < jobCount;)
            run_(owner_, j);
    }
    void worker() {
        uint32_t seen = 0;
        std::unique_lock<std::mutex> lock(mutex_);
        for (;;) {
            begin_.wait(lock, [&] { return stop_ || generation_ != seen; });
            if (stop_)
                return;
            seen = generation_;
            lock.unlock();
            drain();
            lock.lock();
            if (--waiting_ == 0)
                done_.notify_one();
        }
    }
    void *owner_;
    Run run_;
    std::mutex mutex_;
    std::condition_variable begin_, done_;
    std::array<std::thread, 2> workers_;
    std::atomic<int> next_{0};
    uint32_t generation_ = 0;
    size_t waiting_ = 0;
    bool stop_ = false;
};
