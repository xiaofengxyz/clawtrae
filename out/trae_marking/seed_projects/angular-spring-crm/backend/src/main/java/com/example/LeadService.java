package com.example;

                    public class LeadService {
                      public String normalizeStage(String stage) {
                        return stage == null || stage.isBlank() ? "new" : stage;
                      }
                    }
