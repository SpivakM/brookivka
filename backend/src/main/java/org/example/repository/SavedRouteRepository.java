package org.example.repository;

import org.example.entity.SavedRoute;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SavedRouteRepository extends JpaRepository<SavedRoute, Long> {
    List<SavedRoute> findAllByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<SavedRoute> findByUserIdAndRouteKey(Long userId, String routeKey);
    void deleteByUserIdAndRouteKey(Long userId, String routeKey);
}